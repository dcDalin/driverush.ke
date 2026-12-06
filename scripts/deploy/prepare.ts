/**
 * The deploy's set-up steps (`.github/workflows/deploy.yml`), so staging and
 * production are filled the same way and nobody copies keys between
 * dashboards (owner, 2026-12-06). Each step writes what later steps need to
 * `$GITHUB_ENV`, masked in the log.
 *
 *   npx tsx scripts/deploy/prepare.ts <step> --target staging|production
 *
 *   check     names every value still to give in GitHub, all at once
 *   supabase  reads the project's URL, keys and pooler from Supabase (the
 *             access token is enough), and marks the database with its
 *             environment (`app.environment`)
 *   vercel    makes the random secrets the first time (then reads them
 *             back), checks the site's whole set against
 *             app/lib/env/schema.ts, and writes it to the Vercel project for
 *             this environment; on staging also adds staging.driverush.ke and
 *             leaves the preview open (Paystack's webhook, testers' phones)
 *   switches  the project settings `supabase config push` does not reach:
 *             Realtime private channels only, leaked password protection
 *             (a Pro plan feature: a warning on Free)
 *
 * The list of what to give, and where: docs/launch-checklist.md.
 */
import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";

import postgres from "postgres";

import { parseServerEnv } from "../../app/lib/env/schema";
import {
  type ApiKeyRow,
  appEnvFor,
  GENERATED,
  GENERATED_KEYS,
  type GeneratedKey,
  GIVEN_KEYS,
  HOSTED,
  missingGiven,
  pickApiKeys,
  type PoolerRow,
  sessionPoolerUrl,
  type Target,
  targetOf,
  VERCEL,
  type VercelEnvRow,
  vercelRowFor,
} from "./hosted";

const SUPABASE_API = "https://api.supabase.com/v1";
const VERCEL_API = "https://api.vercel.com";

const [step] = process.argv.slice(2);
const at = process.argv.indexOf("--target");
const target = targetOf(at >= 0 ? process.argv[at + 1] : undefined);
const project = HOSTED[target];

function need(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set (docs/launch-checklist.md)`);
  return value;
}

/** Hands a value to the job's later steps, hidden in the log. */
function exportValue(name: string, value: string, secret = true) {
  if (secret) console.log(`::add-mask::${value}`);
  const file = process.env.GITHUB_ENV;
  if (file) appendFileSync(file, `${name}=${value}\n`);
  else console.log(`${name}=${secret ? "(hidden)" : value}`);
}

async function call<T>(
  base: string,
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...init.headers,
    },
  });
  const text = await response.text();
  if (!response.ok)
    throw Object.assign(
      new Error(
        `${init.method ?? "GET"} ${path}: ${response.status} ${text.slice(0, 300)}`,
      ),
      { status: response.status },
    );
  return (text ? JSON.parse(text) : null) as T;
}

const supabaseApi = <T>(path: string, init?: RequestInit) =>
  call<T>(SUPABASE_API, path, need("SUPABASE_ACCESS_TOKEN"), init);

const vercelApi = <T>(path: string, init?: RequestInit) =>
  call<T>(
    VERCEL_API,
    `${path}${path.includes("?") ? "&" : "?"}teamId=${VERCEL.orgId}`,
    need("VERCEL_TOKEN"),
    init,
  );

// ── check ──────────────────────────────────────────────────────────────

function check() {
  const missing = missingGiven(process.env, GIVEN_KEYS);
  if (missing.length) {
    console.log(
      `::error::Still to give in GitHub (${target}): ${missing.join(" ")}. ` +
        "Where each one comes from: docs/launch-checklist.md",
    );
    process.exit(1);
  }
  console.log(`Every value for ${target} is given.`);
}

// ── supabase ───────────────────────────────────────────────────────────

async function supabase() {
  const ref = project.supabaseRef;
  const keys = pickApiKeys(
    await supabaseApi<ApiKeyRow[]>(`/projects/${ref}/api-keys?reveal=true`),
  );
  const dbUrl = sessionPoolerUrl(
    await supabaseApi<PoolerRow[]>(`/projects/${ref}/config/database/pooler`),
    need("SUPABASE_DB_PASSWORD"),
  );

  exportValue("SUPABASE_PROJECT_REF", ref, false);
  exportValue("SUPABASE_URL", `https://${ref}.supabase.co`, false);
  exportValue("SUPABASE_PUBLISHABLE_KEY", keys.publishableKey, false);
  exportValue("SUPABASE_SERVICE_ROLE_KEY", keys.serviceRoleKey);
  exportValue("DATABASE_URL", dbUrl);

  // The staging seed only runs on a database marked staging (seed/staging.ts).
  const sql = postgres(dbUrl, { max: 1, ssl: "require", onnotice: () => {} });
  try {
    await sql.unsafe(
      `alter database postgres set app.environment = '${target satisfies Target}'`,
    );
  } finally {
    await sql.end();
  }
  console.log(`Supabase ${ref}: keys read, database marked ${target}.`);
}

// ── vercel ─────────────────────────────────────────────────────────────

const ENV_PATH = `/v10/projects/${VERCEL.projectId}/env`;

function made(length: number) {
  return randomBytes(length).toString("base64url").slice(0, length);
}

async function generatedSecrets(rows: VercelEnvRow[]) {
  const values = {} as Record<GeneratedKey, string>;
  const fresh: string[] = [];
  for (const key of GENERATED_KEYS) {
    const row = vercelRowFor(rows, key, target);
    if (!row) {
      values[key] = made(GENERATED[key]);
      fresh.push(key);
      continue;
    }
    const { value } = await vercelApi<{ value?: string }>(
      `/v1/projects/${VERCEL.projectId}/env/${row.id}`,
    );
    if (!value)
      throw new Error(
        `${key} is in Vercel (${target}) but cannot be read back (a "sensitive" value). ` +
          "Delete it there and deploy again: the deploy makes a new one.",
      );
    values[key] = value;
  }
  if (fresh.length) console.log(`Made for ${target}: ${fresh.join(", ")}.`);
  return values;
}

async function vercel() {
  const { envs } = await vercelApi<{ envs: VercelEnvRow[] }>(ENV_PATH);
  const generated = await generatedSecrets(envs);
  const appEnv = appEnvFor(
    target,
    process.env,
    {
      url: need("SUPABASE_URL"),
      publishableKey: need("SUPABASE_PUBLISHABLE_KEY"),
      serviceRoleKey: need("SUPABASE_SERVICE_ROLE_KEY"),
    },
    generated,
  );
  // The site's own check, before anything is written: a wrong key stops here.
  parseServerEnv({ ...appEnv, NODE_ENV: "production" });

  const { target: vercelTarget, gitBranch } = project.vercel;
  const records = Object.entries({
    ...appEnv,
    // Kept beside the site's settings so every deploy reads the same one.
    NOTIFICATION_EMAILS_SECRET: generated.NOTIFICATION_EMAILS_SECRET,
  }).map(([key, value]) => ({
    key,
    value,
    type: "encrypted",
    target: vercelTarget,
    ...(gitBranch ? { gitBranch } : {}),
  }));
  await vercelApi(`${ENV_PATH}?upsert=true`, {
    method: "POST",
    body: JSON.stringify(records),
  });
  console.log(`Vercel (${target}): ${records.length} settings written.`);

  // The Edge Function and the database jobs use the same ones.
  for (const key of GENERATED_KEYS) exportValue(key, generated[key]);

  if (target === "staging") {
    const domain = new URL(project.origin).hostname;
    try {
      await vercelApi(`/v10/projects/${VERCEL.projectId}/domains`, {
        method: "POST",
        body: JSON.stringify({ name: domain }),
      });
      console.log(`Added ${domain} to the Vercel project.`);
    } catch (error) {
      if ((error as { status?: number }).status !== 409) throw error;
    }
    // Paystack's webhook and testers' phones reach staging without a Vercel
    // login; staging keeps search engines out itself (vercel.json).
    await vercelApi(`/v9/projects/${VERCEL.projectId}`, {
      method: "PATCH",
      body: JSON.stringify({ ssoProtection: null }),
    });
  }
}

// ── switches ───────────────────────────────────────────────────────────

async function switches() {
  const ref = project.supabaseRef;
  await supabaseApi(`/projects/${ref}/config/realtime`, {
    method: "PATCH",
    body: JSON.stringify({ private_only: true }),
  });
  console.log("Realtime: private channels only.");
  try {
    await supabaseApi(`/projects/${ref}/config/auth`, {
      method: "PATCH",
      body: JSON.stringify({ password_hibp_enabled: true }),
    });
    console.log("Auth: leaked passwords refused.");
  } catch (error) {
    console.log(
      `::warning::Leaked password protection is not on (${target}): it needs Supabase Pro. ${(error as Error).message}`,
    );
  }
}

const steps: Record<string, () => unknown> = {
  check,
  supabase,
  vercel,
  switches,
};
const run = step ? steps[step] : undefined;
if (!run) {
  console.error(`Steps: ${Object.keys(steps).join(", ")}`);
  process.exit(1);
}
try {
  await run();
} catch (error) {
  console.log(`::error::${(error as Error).message}`);
  process.exit(1);
}
