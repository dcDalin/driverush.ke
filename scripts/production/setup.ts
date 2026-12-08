/**
 * `npm run setup:production`: fills the live DriveRush's settings, the ones
 * the native integrations do not (owner, 2026-12-08; docs/deploying.md).
 * Run it from the Terminal panel when setting up, and again whenever a
 * given value or the Auth settings change. Safe to run twice.
 *
 *   Vercel (Production)  the random secrets the first time (then read back),
 *                        what the owner gives (asked once, then kept in
 *                        Vercel), APP_ENV and APP_ORIGIN; the whole set is
 *                        checked against app/lib/env/schema.ts before
 *                        anything is written. The Supabase keys are the
 *                        Vercel and Supabase integration's: written here
 *                        only if it has not yet.
 *   Supabase             once the first push to main has run the migrations:
 *                        Auth (supabase/config.toml with the live overrides,
 *                        `supabase config push`), Realtime private channels
 *                        only, the Edge Function's secrets, the catalog,
 *                        the Vault secrets and the database jobs
 *                        (scripts/catalog-push.ts).
 *
 * It asks for a Supabase access token (supabase.com, Account, Access
 * Tokens) and a Vercel token (Account Settings, Tokens), each typed hidden
 * and never saved; SUPABASE_ACCESS_TOKEN and VERCEL_TOKEN in the shell skip
 * the question.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";

import { parseServerEnv } from "../../app/lib/env/schema";
import { supabaseApi, vercelApi } from "./api";
import { ask, value } from "./ask";
import {
  type ApiKeyRow,
  AUTH_EMAIL_FROM,
  authOverrides,
  FROM_INTEGRATION,
  GENERATED,
  GENERATED_KEYS,
  type GeneratedKey,
  GIVEN,
  GIVEN_KEYS,
  type GivenKey,
  pickApiKeys,
  productionRow,
  PROJECT,
  siteSettings,
  VERCEL,
  type VercelEnvRow,
} from "./project";

const ROOT = join(import.meta.dirname, "../..");
const REF = PROJECT.supabaseRef;
const ENV_PATH = `/v10/projects/${VERCEL.projectId}/env`;

const supabaseToken = await value(
  "SUPABASE_ACCESS_TOKEN",
  "supabase.com, Account, Access Tokens",
  true,
);
const vercelToken = await value(
  "VERCEL_TOKEN",
  "vercel.com, Account Settings, Tokens",
  true,
);
const supabase = supabaseApi(supabaseToken);
const vercel = vercelApi(vercelToken);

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

// ── Vercel: what it holds, what is made, what is asked ───────────────────

const { envs } = await vercel<{ envs: VercelEnvRow[] }>(ENV_PATH);

async function held(key: string) {
  const row = productionRow(envs, key);
  if (!row) return undefined;
  const { value: kept } = await vercel<{ value?: string }>(
    `/v1/projects/${VERCEL.projectId}/env/${row.id}`,
  );
  if (!kept)
    throw new Error(
      `${key} is in Vercel but cannot be read back (a "sensitive" value). Delete it there and run setup again.`,
    );
  return kept;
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
    (await value(key, "not in Vercel yet", GIVEN[key] === "secret"));
}

const kept = {
  EMAIL_FROM: await held("EMAIL_FROM"),
  POSTHOG_HOST: await held("POSTHOG_HOST"),
};
const settings = siteSettings(given, generated, supabaseKeys, kept);
// The site's own check, before anything is written: a wrong value stops here.
const checked = parseServerEnv({ ...settings, NODE_ENV: "production" });
if (checked.PAYSTACK_SECRET_KEY.startsWith("sk_test_"))
  console.log("Paystack: a test key (no real money moves).");

// The integration's Supabase keys stay its own; written only if missing.
const fromIntegration = new Set<string>(FROM_INTEGRATION);
const missingSupabase = FROM_INTEGRATION.filter(
  (key) => !productionRow(envs, key),
);
if (missingSupabase.length)
  console.log(
    `Vercel has no ${missingSupabase.join(", ")} from the Supabase integration yet: written here.`,
  );
const records = Object.entries({
  ...settings,
  NOTIFICATION_EMAILS_SECRET: generated.NOTIFICATION_EMAILS_SECRET,
  GOOGLE_OAUTH_CLIENT_ID: given.GOOGLE_OAUTH_CLIENT_ID,
  GOOGLE_OAUTH_SECRET: given.GOOGLE_OAUTH_SECRET,
})
  .filter(
    ([key]) =>
      !fromIntegration.has(key) ||
      missingSupabase.includes(key as (typeof FROM_INTEGRATION)[number]),
  )
  .map(([key, val]) => ({
    key,
    value: val,
    type: "encrypted",
    target: ["production"],
  }));
await vercel(`${ENV_PATH}?upsert=true`, {
  method: "POST",
  body: JSON.stringify(records),
});
console.log(`Vercel Production: ${records.length} settings written.`);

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

// Auth: config.toml with the live overrides, in a copy (never committed).
const work = mkdtempSync(join(tmpdir(), "driverush-setup-"));
try {
  cpSync(
    join(ROOT, "supabase/config.toml"),
    join(work, "supabase/config.toml"),
  );
  cpSync(join(ROOT, "supabase/templates"), join(work, "supabase/templates"), {
    recursive: true,
  });
  writeFileSync(
    join(work, "supabase/config.toml"),
    readFileSync(join(work, "supabase/config.toml"), "utf8") + authOverrides(),
  );
  const env = {
    ...process.env,
    SUPABASE_ACCESS_TOKEN: supabaseToken,
    RESEND_SMTP_PASSWORD: given.RESEND_API_KEY,
    AUTH_EMAIL_FROM,
    GOOGLE_OAUTH_CLIENT_ID: given.GOOGLE_OAUTH_CLIENT_ID,
    GOOGLE_OAUTH_SECRET: given.GOOGLE_OAUTH_SECRET,
    // config.toml's own (local) Google entry reads these.
    SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID: given.GOOGLE_OAUTH_CLIENT_ID,
    SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET: given.GOOGLE_OAUTH_SECRET,
  };
  // The repo's own CLI: npx from the temp folder (outside the repo) would
  // fetch the newest one instead, which had no darwin-arm64 build on
  // 2026-12-08.
  const cli = join(ROOT, "node_modules/.bin/supabase");
  const diff = spawnSync(
    cli,
    ["config", "diff", `--remote=${REF}`, "--workdir", work],
    { stdio: "inherit", env, cwd: work },
  );
  if (diff.status !== 0) throw new Error("supabase config diff failed.");
  const sure = await ask(
    "Push these Auth settings to the live project? [y/N] ",
  );
  if (/^y/i.test(sure)) {
    const push = spawnSync(
      cli,
      ["config", "push", `--remote=${REF}`, "--workdir", work, "--yes"],
      { stdio: "inherit", env, cwd: work },
    );
    if (push.status !== 0) throw new Error("supabase config push failed.");
    console.log("Auth settings pushed.");
  } else console.log("Auth settings left as they are.");
} finally {
  rmSync(work, { recursive: true, force: true });
}

await supabase(`/projects/${REF}/config/realtime`, {
  method: "PATCH",
  body: JSON.stringify({ private_only: true }),
});
console.log("Realtime: private channels only.");

await supabase(`/projects/${REF}/secrets`, {
  method: "POST",
  body: JSON.stringify(
    Object.entries({
      NOTIFICATION_EMAILS_SECRET: generated.NOTIFICATION_EMAILS_SECRET,
      EMAIL_TOKEN_SECRET: generated.EMAIL_TOKEN_SECRET,
      RESEND_API_KEY: given.RESEND_API_KEY,
      EMAIL_FROM: settings.EMAIL_FROM,
      SITE_URL: PROJECT.origin,
    }).map(([name, val]) => ({ name, value: val })),
  ),
});
console.log("Edge Function secrets set.");

const push = spawnSync("npx", ["tsx", "scripts/catalog-push.ts"], {
  stdio: "inherit",
  cwd: ROOT,
  env: {
    ...process.env,
    SUPABASE_URL: supabaseKeys.url,
    SUPABASE_SECRET_KEY: supabaseKeys.secretKey,
    NOTIFICATION_EMAILS_SECRET: generated.NOTIFICATION_EMAILS_SECRET,
  },
});
if (push.status !== 0) process.exit(push.status ?? 1);
console.log(`Done: ${PROJECT.origin} is set up.`);
