/**
 * `npm run setup:production`: fills the live DriveRush's settings, the ones
 * the native integrations do not (owner, 2026-12-08; docs/deploying.md).
 * Run it from the Terminal panel when setting up, and again whenever a
 * given value changes. Safe to run twice.
 *
 *   Netlify (the site)   the random secrets the first time (then read back),
 *                        what the owner gives (asked once, then kept in
 *                        Netlify), APP_ENV, APP_ORIGIN and the Supabase
 *                        keys (read from Supabase each run); the whole set
 *                        is checked against app/lib/env/schema.ts before
 *                        anything is written.
 *   Supabase             once the first push to main has run the migrations:
 *                        Realtime private channels only, the project
 *                        secrets (the Edge Functions', Paystack's and
 *                        Resend's keys among them: asked each run, Enter
 *                        keeps Supabase's; and Auth's for
 *                        supabase/config.toml's remotes block), the Vault
 *                        secrets and the database jobs
 *                        (scripts/jobs-push.ts); then a diff of the live
 *                        Auth settings against config.toml. Auth itself
 *                        comes from git: Supabase's GitHub integration
 *                        applies config.toml on every push to main.
 *
 * It asks for a Supabase access token (supabase.com, Account, Access
 * Tokens) and a Netlify token (User settings, Applications, Personal access
 * tokens), each typed hidden and never saved; SUPABASE_ACCESS_TOKEN and
 * NETLIFY_AUTH_TOKEN in the shell skip the question.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";

import { parseServerEnv } from "../../app/lib/env/schema";
import { netlifyApi, supabaseApi } from "./api";
import { ask, value } from "./ask";
import {
  type ApiKeyRow,
  authSecrets,
  DEFAULTS,
  GENERATED,
  GENERATED_KEYS,
  type GeneratedKey,
  GIVEN,
  GIVEN_KEYS,
  type GivenKey,
  NETLIFY,
  type NetlifyEnvRow,
  pickApiKeys,
  productionValue,
  PROJECT,
  siteSettings,
  SUPABASE_ONLY,
  VAPID_SUBJECT,
} from "./project";
import { makeVapidKeys, publicKeyOf } from "./vapid";

const ROOT = join(import.meta.dirname, "../..");
/** The repository: supabase/ and the CLI npm installed for every workspace. */
const REPO = join(ROOT, "../..");
const REF = PROJECT.supabaseRef;
const ENV_PATH = `/accounts/${NETLIFY.accountId}/env`;
const SITE = `site_id=${NETLIFY.siteId}`;

const supabaseToken = await value(
  "SUPABASE_ACCESS_TOKEN",
  "supabase.com, Account, Access Tokens",
  true,
);
const netlifyToken = await value(
  "NETLIFY_AUTH_TOKEN",
  "app.netlify.com, User settings, Applications, Personal access tokens",
  true,
);
const supabase = supabaseApi(supabaseToken);
const netlify = netlifyApi(netlifyToken);

// ── Supabase's keys ──────────────────────────────────────────────────────

const keys = pickApiKeys(
  await supabase<ApiKeyRow[]>(`/projects/${REF}/api-keys?reveal=true`),
);
const supabaseKeys = {
  url: `https://${REF}.supabase.co`,
  publishableKey: keys.publishableKey,
  secretKey: keys.secretKey,
};
console.log(`Supabase ${REF}: keys read.`);

// ── Netlify: what it holds, what is made, what is asked ──────────────────

const envs = await netlify<NetlifyEnvRow[]>(`${ENV_PATH}?${SITE}`);

async function held(key: string) {
  const row = productionValue(envs, key);
  if (!row) return undefined;
  if (row.secret || !row.value)
    throw new Error(
      `${key} is in Netlify but cannot be read back (a secret value). Delete it there and run setup again.`,
    );
  return row.value;
}

const generated = {} as Record<GeneratedKey, string>;
const made: string[] = [];
for (const key of GENERATED_KEYS) {
  const kept = await held(key);
  generated[key] =
    kept ??
    randomBytes(GENERATED[key]).toString("base64url").slice(0, GENERATED[key]);
  if (!kept) made.push(key);
}
if (made.length) console.log(`Made: ${made.join(", ")}.`);

const given = {} as Record<GivenKey, string>;
for (const key of GIVEN_KEYS) {
  given[key] =
    process.env[key]?.trim() ||
    (await held(key)) ||
    (await value(key, "not in Netlify yet", GIVEN[key] === "secret"));
}

// Web push's VAPID pair (owner, 2026-12-12): made once and kept in Netlify
// beside its public half; never made again, or every phone that allowed
// notifications would have to allow them again.
const vapidKept = await held("VAPID_KEYS");
const vapidKeys = vapidKept ?? (await makeVapidKeys()).keys;
if (!vapidKept) console.log("Made: VAPID_KEYS (web push).");
const vapidPublicKey = publicKeyOf(vapidKeys);

const kept = { POSTHOG_HOST: await held("POSTHOG_HOST") };
const emailFrom = (await held("EMAIL_FROM")) || DEFAULTS.EMAIL_FROM;
const settings = siteSettings(
  given,
  generated,
  supabaseKeys,
  vapidPublicKey,
  kept,
);
// The site's own check, before anything is written: a wrong value stops here.
parseServerEnv({ ...settings, NODE_ENV: "production" });

// Paystack's key is the payments function's alone (owner, 2026-12-09).
// Supabase cannot show it back: from the shell, else asked; Enter keeps the
// one Supabase has.
const paystackKey =
  process.env.PAYSTACK_SECRET_KEY?.trim() ||
  (await ask(
    "PAYSTACK_SECRET_KEY (Paystack, Settings, API Keys; Enter keeps the key Supabase has): ",
    true,
  ));
if (paystackKey && !SUPABASE_ONLY.PAYSTACK_SECRET_KEY.test(paystackKey)) {
  console.error("PAYSTACK_SECRET_KEY must be a sk_live_ or sk_test_ key.");
  process.exit(1);
}
if (paystackKey.startsWith("sk_test_"))
  console.log("Paystack: a test key (no real money moves).");

// Resend's key is Supabase's alone too (the email function and Auth's SMTP;
// the site sends no email): the same way as Paystack's.
const resendKey =
  process.env.RESEND_API_KEY?.trim() ||
  (await ask(
    "RESEND_API_KEY (Resend, API Keys; Enter keeps the key Supabase has): ",
    true,
  ));
if (resendKey && !SUPABASE_ONLY.RESEND_API_KEY.test(resendKey)) {
  console.error("RESEND_API_KEY must be a re_ key.");
  process.exit(1);
}

const records = Object.entries({
  ...settings,
  NOTIFICATION_EMAILS_SECRET: generated.NOTIFICATION_EMAILS_SECRET,
  // Kept here only: the site reads its public half, the function the pair.
  VAPID_KEYS: vapidKeys,
}).map(([key, val]) => ({
  key,
  // Every scope: the Personal plan refuses scopes (2026-12-13).
  values: [{ context: "all", value: val }],
  is_secret: false,
}));
for (const record of records) {
  if (envs.some((row) => row.key === record.key))
    await netlify(`${ENV_PATH}/${record.key}?${SITE}`, {
      method: "PUT",
      body: JSON.stringify(record),
    });
  else
    await netlify(`${ENV_PATH}?${SITE}`, {
      method: "POST",
      body: JSON.stringify([record]),
    });
}
console.log(`Netlify: ${records.length} settings written.`);

// ── Supabase: only once the migrations have run ─────────────────────────

const client = createClient(supabaseKeys.url, supabaseKeys.secretKey, {
  auth: { persistSession: false },
});
const probe = await client.from("plans").select("id").limit(1);
if (probe.error) {
  console.log(
    `The live database has no schema yet (${probe.error.message}).\n` +
      "Push main (Supabase's GitHub integration runs the migrations), then run setup again for the Supabase part.",
  );
  process.exit(0);
}

await supabase(`/projects/${REF}/config/realtime`, {
  method: "PATCH",
  body: JSON.stringify({ private_only: true }),
});
console.log("Realtime: private channels only.");

// The payment jobs' bearer secret (owner, 2026-12-09): only pg_cron (from
// Vault) and the payments function hold it, so it is made anew each run and
// set on both sides below, never kept in Netlify.
const paymentJobsSecret = randomBytes(32).toString("base64url");

await supabase(`/projects/${REF}/secrets`, {
  method: "POST",
  body: JSON.stringify(
    Object.entries({
      NOTIFICATION_EMAILS_SECRET: generated.NOTIFICATION_EMAILS_SECRET,
      PAYMENT_JOBS_SECRET: paymentJobsSecret,
      ...(paystackKey ? { PAYSTACK_SECRET_KEY: paystackKey } : {}),
      EMAIL_TOKEN_SECRET: generated.EMAIL_TOKEN_SECRET,
      ...(resendKey ? { RESEND_API_KEY: resendKey } : {}),
      EMAIL_FROM: emailFrom,
      SITE_URL: PROJECT.origin,
      // Web push: the function signs with the pair, as DriveRush.
      VAPID_KEYS: vapidKeys,
      VAPID_SUBJECT: VAPID_SUBJECT,
      // Auth's, read by supabase/config.toml's remotes block (env()) when
      // Supabase's GitHub integration applies it on a push to main.
      ...authSecrets(given, resendKey),
    }).map(([name, val]) => ({ name, value: val })),
  ),
});
console.log("Project secrets set (the Edge Functions' and Auth's).");

// Auth comes from git (owner, 2026-12-08): Supabase's GitHub integration
// applies supabase/config.toml and its remotes block on every push to main.
// This only shows where the live project differs from the file: nothing,
// or what the next push to main will change.
const diff = spawnSync(
  // The repo's own CLI: npx would fetch the newest, which had no
  // darwin-arm64 build on 2026-12-08.
  join(REPO, "node_modules/.bin/supabase"),
  ["config", "diff", `--remote=${REF}`, "--workdir", REPO],
  {
    stdio: "inherit",
    cwd: REPO,
    env: {
      ...process.env,
      SUPABASE_ACCESS_TOKEN: supabaseToken,
      // Only to fill env() for the comparison: a key kept in Supabase is
      // not shown back, so the SMTP password may show as differing.
      RESEND_SMTP_PASSWORD: resendKey || "kept-in-supabase",
      ...authSecrets(given, resendKey),
    },
  },
);
if (diff.status !== 0) throw new Error("supabase config diff failed.");
console.log(
  "Above: the live project against supabase/config.toml. Anything that differs is applied by the next push to main.",
);

const push = spawnSync("npx", ["tsx", "scripts/jobs-push.ts"], {
  stdio: "inherit",
  cwd: ROOT,
  env: {
    ...process.env,
    SUPABASE_URL: supabaseKeys.url,
    SUPABASE_SECRET_KEY: supabaseKeys.secretKey,
    NOTIFICATION_EMAILS_SECRET: generated.NOTIFICATION_EMAILS_SECRET,
    PAYMENT_JOBS_SECRET: paymentJobsSecret,
  },
});
if (push.status !== 0) process.exit(push.status ?? 1);
console.log(`Done: ${PROJECT.origin} is set up.`);
