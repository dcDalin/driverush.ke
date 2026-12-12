/**
 * The one live DriveRush (owner, 2026-12-08): git `main` is driverush.ke,
 * on one Supabase project and Vercel's Production, with the native
 * integrations doing the deploys (docs/deploying.md). Plain data and pure
 * functions for `npm run setup:production` (`setup.ts`),
 * `npm run make-su` (`make-su.ts`) and `npm run db:backup` (`backup.ts`).
 *
 * The Supabase project is in eu-west-1 (Ireland), so Vercel's functions run
 * in `dub1` (vercel.json `regions`). Project refs and Vercel ids are not
 * secret: the ref is in every page's Supabase URL.
 */

export const PROJECT = {
  supabaseRef: "uknkeasnhufgbpmxpcss",
  origin: "https://driverush.ke",
  /**
   * The database's pooler, over IPv4 (the direct address is IPv6 only on
   * Free). Port 5432 is session mode, which pg_dump needs.
   */
  pooler: "aws-1-eu-west-1.pooler.supabase.com",
} as const;

/**
 * The live database's address for `npm run db:backup`, without the
 * password: that goes in PGPASSWORD, so it is never in an argument list.
 */
export function backupDbUrl() {
  return `postgresql://postgres.${PROJECT.supabaseRef}@${PROJECT.pooler}:5432/postgres`;
}

/** One backup's folder name: when it was taken, in UTC, sortable. */
export function backupStamp(at: Date) {
  return at.toISOString().slice(0, 16).replace("T", "-").replace(":", "");
}

/** Vercel project `driverush-ke` on the "Dalin Oluoch's projects" team. */
export const VERCEL = {
  orgId: "team_FDJiV4BAZTQFzSgNu1PMT5H0",
  projectId: "prj_ZPYqlPRH7Bw2XejSpBIhIJcEBYBV",
} as const;

/** Who the pushes say they are from (VAPID's contact, a Supabase secret). */
export const VAPID_SUBJECT = "mailto:hello@driverush.ke";

/** Next to the Supabase project (eu-west-1): vercel.json `regions`. */
export const VERCEL_REGION = "dub1";

/**
 * Random values the site needs, made the first time and kept in Vercel
 * (never shown, never typed by anyone). The number is the length made.
 * Changing one later has a cost, so setup never remakes a value that
 * exists: SESSION_SECRET signs everyone out, EMAIL_TOKEN_SECRET breaks
 * every "Stop these emails" link already sent.
 */
export const GENERATED = {
  SESSION_SECRET: 48,
  HONEYPOT_SECRET: 48,
  EMAIL_TOKEN_SECRET: 48,
  NOTIFICATION_EMAILS_SECRET: 32,
} as const;

export type GeneratedKey = keyof typeof GENERATED;
export const GENERATED_KEYS = Object.keys(GENERATED) as GeneratedKey[];

/**
 * What the owner gives once, asked for by setup and then kept in Vercel's
 * Production settings (`secret`: typed hidden). Google's pair is read
 * by the site (it runs Google's round trip itself) and by Supabase Auth
 * (which checks the ID token against it).
 */
export const GIVEN = {
  /**
   * Google Cloud `driverush`, Google Auth Platform, Clients, "DriveRush"
   * (the one client, also used locally).
   */
  GOOGLE_OAUTH_CLIENT_ID: "plain",
  GOOGLE_OAUTH_SECRET: "secret",
  /** PostHog project 755646, Settings, Project token (phc_…). */
  POSTHOG_PROJECT_TOKEN: "plain",
  /** Google Analytics, the "DriveRush" property (G-…). */
  GA_MEASUREMENT_ID: "plain",
  /** Meta Events Manager, the pixel's number. */
  META_PIXEL_ID: "plain",
  /** TikTok Events Manager, the pixel's code. */
  TIKTOK_PIXEL_ID: "plain",
} as const;

export type GivenKey = keyof typeof GIVEN;
export const GIVEN_KEYS = Object.keys(GIVEN) as GivenKey[];

/**
 * Settings with a sensible value (kept as is once in Vercel; EMAIL_FROM is
 * the email function's, a Supabase secret only).
 */
export const DEFAULTS = {
  EMAIL_FROM: "DriveRush <hello@driverush.ke>",
  POSTHOG_HOST: "https://us.i.posthog.com",
} as const;

/**
 * Written into Vercel by the Vercel and Supabase integration, never by
 * setup: the site reads these names as the integration writes them.
 */
export const FROM_INTEGRATION = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
] as const;

/** Server settings the live site never has (local development only). */
export const LOCAL_ONLY = ["NODE_ENV"];

/**
 * Given values only Supabase holds (owner, 2026-12-09: Supabase does the
 * work, Vercel presents): project secrets for the Edge Functions, never in
 * Vercel. Supabase cannot show a secret back, so setup asks each run, and
 * Enter keeps the one Supabase has.
 */
export const SUPABASE_ONLY = {
  /**
   * Paystack, Settings, API Keys: the live key (sk_live_) of the "Gonasi"
   * business until DriveRush's own is approved (owner, 2026-12-08). Only
   * the payments function holds it.
   */
  PAYSTACK_SECRET_KEY: /^sk_(live|test)_\w+$/,
  /**
   * Resend, API Keys: a sending key for driverush.ke (re_…), for the email
   * function (owner, 2026-12-09: the site sends no email) and Auth's SMTP.
   */
  RESEND_API_KEY: /^re_\w+$/,
} as const;

/**
 * Settings the site once had and no longer reads: setup removes them from
 * Vercel once Supabase holds what replaced them.
 */
export const RETIRED_FROM_VERCEL = [
  "CRON_SECRET",
  "PAYSTACK_SECRET_KEY",
  "PAYSTACK_API_BASE",
  "RESEND_API_KEY",
  "EMAIL_FROM",
] as const;

export type SupabaseKeys = {
  url: string;
  publishableKey: string;
  secretKey: string;
};

/** Every setting the site runs on (app/lib/env/schema.ts), Supabase's included. */
export function siteSettings(
  given: Record<GivenKey, string>,
  generated: Record<GeneratedKey, string>,
  supabase: SupabaseKeys,
  /** The VAPID pair's public half (`vapid.ts`), kept with the pair. */
  vapidPublicKey: string,
  kept: Partial<Record<"POSTHOG_HOST", string>> = {},
): Record<string, string> {
  return {
    APP_ENV: "production",
    APP_ORIGIN: PROJECT.origin,
    SUPABASE_URL: supabase.url,
    SUPABASE_PUBLISHABLE_KEY: supabase.publishableKey,
    SUPABASE_SECRET_KEY: supabase.secretKey,
    GOOGLE_OAUTH_CLIENT_ID: given.GOOGLE_OAUTH_CLIENT_ID,
    GOOGLE_OAUTH_SECRET: given.GOOGLE_OAUTH_SECRET,
    SESSION_SECRET: generated.SESSION_SECRET,
    HONEYPOT_SECRET: generated.HONEYPOT_SECRET,
    EMAIL_TOKEN_SECRET: generated.EMAIL_TOKEN_SECRET,
    POSTHOG_PROJECT_TOKEN: given.POSTHOG_PROJECT_TOKEN,
    POSTHOG_HOST: kept.POSTHOG_HOST || DEFAULTS.POSTHOG_HOST,
    GA_MEASUREMENT_ID: given.GA_MEASUREMENT_ID,
    META_PIXEL_ID: given.META_PIXEL_ID,
    TIKTOK_PIXEL_ID: given.TIKTOK_PIXEL_ID,
    VAPID_PUBLIC_KEY: vapidPublicKey,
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
  const secretKey =
    find((row) => row.type === "secret") ??
    find((row) => row.name === "service_role");
  if (!publishableKey || !secretKey)
    throw new Error(
      "The Supabase project has no publishable and secret key to read: check the access token's account.",
    );
  return { publishableKey, secretKey };
}

/** Vercel's record of one setting (`GET /v10/projects/:id/env`). */
export type VercelEnvRow = {
  id: string;
  key: string;
  target?: string[] | string | null;
  type?: string | null;
};

/** The record that serves Production. */
export function productionRow(rows: readonly VercelEnvRow[], key: string) {
  return rows.find((row) => {
    if (row.key !== key) return false;
    const targets = Array.isArray(row.target) ? row.target : [row.target];
    return targets.includes("production");
  });
}

/**
 * The project secrets supabase/config.toml's remotes block reads (`env()`)
 * when Supabase's GitHub integration applies it on a push to main (owner,
 * 2026-12-08: Auth comes from git; its secrets never go in the public file).
 * Setup sets them from the values Vercel holds, and Resend's key when it
 * was given this run (empty: Supabase keeps the one it has).
 */
export function authSecrets(
  given: Pick<
    Record<GivenKey, string>,
    "GOOGLE_OAUTH_CLIENT_ID" | "GOOGLE_OAUTH_SECRET"
  >,
  resendKey: string,
) {
  return {
    ...(resendKey ? { RESEND_SMTP_PASSWORD: resendKey } : {}),
    GOOGLE_OAUTH_CLIENT_ID: given.GOOGLE_OAUTH_CLIENT_ID,
    GOOGLE_OAUTH_SECRET: given.GOOGLE_OAUTH_SECRET,
  };
}
