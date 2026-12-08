/**
 * The two hosted DriveRush environments, and how the deploy fills their
 * settings (owner, 2026-12-06: staging and production set up the same way,
 * with as little by hand as possible). Plain data and pure functions: the
 * deploy's steps are in `prepare.ts`, the checklist in
 * docs/launch-checklist.md.
 *
 * Supabase: the DriveRush organisation on mcdalinoluoch's account, both
 * projects in eu-west-1 (Ireland), so Vercel's functions run in `dub1`
 * (vercel.json `regions`). Project refs and Vercel ids are not secret: the
 * refs are in every page's Supabase URL.
 */

export const HOSTED = {
  staging: {
    supabaseRef: "nozbnmicjigmjnxrtntb",
    origin: "https://staging.driverush.ke",
    /** Vercel's Preview scope, limited to the `staging` branch. */
    vercel: { target: ["preview"], gitBranch: "staging" },
  },
  production: {
    supabaseRef: "uknkeasnhufgbpmxpcss",
    origin: "https://driverush.ke",
    vercel: { target: ["production"], gitBranch: undefined },
  },
} as const;

export type Target = keyof typeof HOSTED;

/**
 * Whether both of a script's addresses lead to the staging project: the
 * API at `<ref>.supabase.co`, the database directly (`db.<ref>.supabase.co`)
 * or through the pooler (user `postgres.<ref>`). The staging seed's guard: a
 * production address can never pass it. (A database setting cannot do this
 * on hosted Supabase: `postgres` is not allowed to set `app.*` values.)
 */
export function onStagingProject(apiUrl: string, dbUrl: string) {
  const ref = HOSTED.staging.supabaseRef;
  try {
    const api = new URL(apiUrl);
    const db = new URL(dbUrl);
    return (
      api.hostname === `${ref}.supabase.co` &&
      (db.hostname === `db.${ref}.supabase.co` ||
        decodeURIComponent(db.username) === `postgres.${ref}`)
    );
  } catch {
    return false;
  }
}

export function targetOf(value: string | undefined): Target {
  if (value === "staging" || value === "production") return value;
  throw new Error(`--target must be staging or production, not ${value}`);
}

/** Vercel project `driverush-ke` on the "Dalin Oluoch's projects" team. */
export const VERCEL = {
  orgId: "team_FDJiV4BAZTQFzSgNu1PMT5H0",
  projectId: "prj_ZPYqlPRH7Bw2XejSpBIhIJcEBYBV",
} as const;

/** Next to the Supabase projects (eu-west-1): vercel.json `regions`. */
export const VERCEL_REGION = "dub1";

/**
 * Random values each environment needs, made by the deploy the first time
 * and kept in Vercel (never shown, never typed by anyone). The number is the
 * length made. Changing one later has a cost, so the deploy never remakes a
 * value that exists: SESSION_SECRET signs everyone out, EMAIL_TOKEN_SECRET
 * breaks every "Stop these emails" link already sent.
 */
export const GENERATED = {
  SESSION_SECRET: 48,
  HONEYPOT_SECRET: 48,
  EMAIL_TOKEN_SECRET: 48,
  NOTIFICATION_EMAILS_SECRET: 32,
  CRON_SECRET: 32,
} as const;

export type GeneratedKey = keyof typeof GENERATED;
export const GENERATED_KEYS = Object.keys(GENERATED) as GeneratedKey[];

/**
 * What the owner gives, by its GitHub name (a secret or a variable, on the
 * repository or on the environment: GitHub hands the job the environment's
 * when both exist). Everything else is worked out or made.
 */
export const GIVEN = {
  /** Repository secret: supabase.com, Account, Access Tokens. */
  SUPABASE_ACCESS_TOKEN: "secret",
  /** Environment secret: the project's database password. */
  SUPABASE_DB_PASSWORD: "secret",
  /** Repository secret: vercel.com, Account Settings, Tokens. */
  VERCEL_TOKEN: "secret",
  /** Environment secret: sk_test_ on staging, sk_live_ on production. */
  PAYSTACK_SECRET_KEY: "secret",
  /** Secret (repository, or each environment for separate keys). */
  RESEND_API_KEY: "secret",
  /** Repository: the "DriveRush (prod)" OAuth client serves both. */
  GOOGLE_OAUTH_CLIENT_ID: "variable",
  GOOGLE_OAUTH_SECRET: "secret",
  /** Repository variables: one PostHog project, one pixel each. */
  POSTHOG_PROJECT_TOKEN: "variable",
  META_PIXEL_ID: "variable",
  TIKTOK_PIXEL_ID: "variable",
  /** Environment variable: GA "DriveRush (dev)" on staging. */
  GA_MEASUREMENT_ID: "variable",
} as const;

export type GivenKey = keyof typeof GIVEN;
export const GIVEN_KEYS = Object.keys(GIVEN) as GivenKey[];

/** Only the staging seed needs these (`.github/workflows/staging-seed.yml`). */
export const GIVEN_FOR_SEED = ["STAGING_SEED_PASSWORD"] as const;

/** Settings with a sensible value unless a GitHub variable says otherwise. */
export const DEFAULTS = {
  EMAIL_FROM: "DriveRush <hello@driverush.ke>",
  AUTH_EMAIL_FROM: "hello@driverush.ke",
  POSTHOG_HOST: "https://us.i.posthog.com",
} as const;

/** Server settings the hosted site never has (local development only). */
export const LOCAL_ONLY = ["NODE_ENV", "PAYSTACK_API_BASE", "MAILPIT_URL"];

type Source = Record<string, string | undefined>;

/** The given values that are empty, in GitHub's names. */
export function missingGiven(source: Source, keys: readonly string[]) {
  return keys.filter((key) => !source[key]?.trim());
}

export type SupabaseKeys = {
  url: string;
  publishableKey: string;
  serviceRoleKey: string;
};

/** Every setting the site runs on in `target` (app/lib/env/schema.ts). */
export function appEnvFor(
  target: Target,
  source: Source,
  supabase: SupabaseKeys,
  generated: Record<GeneratedKey, string>,
): Record<string, string> {
  const given = (key: GivenKey) => source[key]?.trim() ?? "";
  const or = (key: keyof typeof DEFAULTS) =>
    source[key]?.trim() || DEFAULTS[key];
  return {
    APP_ENV: target,
    APP_ORIGIN: HOSTED[target].origin,
    SUPABASE_URL: supabase.url,
    SUPABASE_PUBLISHABLE_KEY: supabase.publishableKey,
    SUPABASE_SERVICE_ROLE_KEY: supabase.serviceRoleKey,
    SESSION_SECRET: generated.SESSION_SECRET,
    HONEYPOT_SECRET: generated.HONEYPOT_SECRET,
    PAYSTACK_SECRET_KEY: given("PAYSTACK_SECRET_KEY"),
    EMAIL_FROM: or("EMAIL_FROM"),
    RESEND_API_KEY: given("RESEND_API_KEY"),
    EMAIL_TOKEN_SECRET: generated.EMAIL_TOKEN_SECRET,
    CRON_SECRET: generated.CRON_SECRET,
    POSTHOG_PROJECT_TOKEN: given("POSTHOG_PROJECT_TOKEN"),
    POSTHOG_HOST: or("POSTHOG_HOST"),
    GA_MEASUREMENT_ID: given("GA_MEASUREMENT_ID"),
    META_PIXEL_ID: given("META_PIXEL_ID"),
    TIKTOK_PIXEL_ID: given("TIKTOK_PIXEL_ID"),
  };
}

/** A project's API keys (Management API `api-keys?reveal=true`). */
export type ApiKeyRow = {
  name?: string | null;
  type?: string | null;
  api_key?: string | null;
};

/** The publishable and secret keys, else the legacy anon and service_role. */
export function pickApiKeys(rows: readonly ApiKeyRow[]) {
  const find = (test: (row: ApiKeyRow) => boolean) =>
    rows.find((row) => test(row) && row.api_key)?.api_key ?? undefined;
  const publishableKey =
    find((row) => row.type === "publishable") ??
    find((row) => row.name === "anon");
  const serviceRoleKey =
    find((row) => row.type === "secret") ??
    find((row) => row.name === "service_role");
  if (!publishableKey || !serviceRoleKey)
    throw new Error(
      "The Supabase project has no publishable and secret key to read: check the access token's account.",
    );
  return { publishableKey, serviceRoleKey };
}

/** A project's pooler (Management API `config/database/pooler`). */
export type PoolerRow = {
  database_type?: string | null;
  db_user?: string | null;
  db_host?: string | null;
  db_name?: string | null;
};

/**
 * The session pooler's connection string (port 5432): the direct host is
 * IPv6 only, and GitHub's runners have no IPv6.
 */
export function sessionPoolerUrl(rows: readonly PoolerRow[], password: string) {
  const row =
    rows.find((r) => r.database_type === "PRIMARY" && r.db_host) ??
    rows.find((r) => r.db_host);
  if (!row?.db_host || !row.db_user)
    throw new Error("The Supabase project has no pooler to connect through.");
  const user = encodeURIComponent(row.db_user);
  const pass = encodeURIComponent(password);
  return `postgresql://${user}:${pass}@${row.db_host}:5432/${row.db_name || "postgres"}`;
}

/** Vercel's record of one setting (`GET /v10/projects/:id/env`). */
export type VercelEnvRow = {
  id: string;
  key: string;
  target?: string[] | string | null;
  gitBranch?: string | null;
  type?: string | null;
};

/** The record that serves `target`: Preview on `staging`, or Production. */
export function vercelRowFor(
  rows: readonly VercelEnvRow[],
  key: string,
  target: Target,
) {
  const want = HOSTED[target].vercel;
  return rows.find((row) => {
    if (row.key !== key) return false;
    const targets = Array.isArray(row.target) ? row.target : [row.target];
    if (!targets.includes(want.target[0])) return false;
    return target === "production" || row.gitBranch === want.gitBranch;
  });
}
