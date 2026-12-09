/**
 * Every setting DriveRush runs on, in one place (gonasi's `env.server.ts`,
 * owner 2026-12-05): local, the tests and production run the same code
 * with different values, and none of them is optional. There are no
 * switches: a missing or malformed value stops the app before it serves
 * anything (`initEnv`), from `npm run dev`, `npm run build`
 * (`vite.config.ts`) and the server's start (`entry.server.tsx`).
 *
 * What differs between environments follows `APP_ENV`, never a flag:
 *   - payments (owner, 2026-12-05): development and test pay on the local
 *     stand-in Paystack (`e2e/support/fake-paystack.ts`, started by
 *     `npm run dev` and the end-to-end servers); production pays on
 *     Paystack itself with real money on a live key (owner, 2026-12-08:
 *     the owner's approved "Gonasi" business until DriveRush's own is
 *     approved; `sk_live_` there only, and a `sk_test_` key still works);
 *   - email: Resend in production, the local stack's Mailpit in development
 *     and test;
 *   - analytics: never sent from test (the end-to-end servers).
 *
 * The browser gets only `CLIENT_KEYS` (`getClientEnv`), all public by
 * design. Every key is documented in `.env.example`; a test keeps the two
 * in step (`schema.test.ts`). No server code here: `vite.config.ts` and the
 * scripts import it too.
 */
import { z } from "zod";

export const APP_ENVS = ["development", "test", "production"] as const;
export type AppEnv = (typeof APP_ENVS)[number];

const required = (name: string) =>
  z
    .string({ error: `${name} is required` })
    .trim()
    .min(1, `${name} is required`);

const secret = (name: string, min = 32) =>
  required(name).min(min, `${name} must be at least ${min} characters`);

const origin = (name: string) =>
  z
    .url({ error: `${name} must be a URL, like https://driverush.ke` })
    .transform((value) => new URL(value).origin);

export const serverEnvSchema = z
  .object({
    /** Set by the runtime (Vite, react-router-serve, Vercel), never by hand. */
    NODE_ENV: z
      .enum(["development", "production", "test"], {
        error: "NODE_ENV must be development, production or test",
      })
      .default("development"),
    APP_ENV: z.enum(APP_ENVS, {
      error: `APP_ENV must be one of ${APP_ENVS.join(", ")}`,
    }),
    /** The site's own address: links in emails, Paystack's return page. */
    APP_ORIGIN: origin("APP_ORIGIN"),

    // ── Supabase ──────────────────────────────────────────────────────
    SUPABASE_URL: z.url({ error: "SUPABASE_URL must be a URL" }),
    SUPABASE_PUBLISHABLE_KEY: required("SUPABASE_PUBLISHABLE_KEY"),
    SUPABASE_SECRET_KEY: required("SUPABASE_SECRET_KEY"),

    // ── Google sign-in ────────────────────────────────────────────────
    // The site runs Google's round trip itself (owner, 2026-12-09:
    // `lib/auth/google.server.ts`), so Google's page names driverush.ke,
    // not the Supabase project. The one "DriveRush" client, the same pair
    // Supabase Auth checks the ID token against.
    GOOGLE_OAUTH_CLIENT_ID: z
      .string({ error: "GOOGLE_OAUTH_CLIENT_ID is required" })
      .regex(
        /^[\w-]+\.apps\.googleusercontent\.com$/,
        "GOOGLE_OAUTH_CLIENT_ID must be a Google client id (….apps.googleusercontent.com)",
      ),
    GOOGLE_OAUTH_SECRET: required("GOOGLE_OAUTH_SECRET"),

    // ── Forms and cookies ─────────────────────────────────────────────
    SESSION_SECRET: secret("SESSION_SECRET"),
    HONEYPOT_SECRET: secret("HONEYPOT_SECRET"),

    // ── Email ─────────────────────────────────────────────────────────
    EMAIL_FROM: required("EMAIL_FROM"),
    RESEND_API_KEY: z.string().trim().optional(),
    MAILPIT_URL: z.string().trim().optional(),
    /** Signs "Stop these emails" links; the Edge Function's own value. */
    EMAIL_TOKEN_SECRET: secret("EMAIL_TOKEN_SECRET"),

    // ── Analytics (sent to the browser) ───────────────────────────────
    POSTHOG_PROJECT_TOKEN: required("POSTHOG_PROJECT_TOKEN"),
    POSTHOG_HOST: z.url({ error: "POSTHOG_HOST must be a URL" }),
    GA_MEASUREMENT_ID: z
      .string({ error: "GA_MEASUREMENT_ID is required" })
      .regex(/^G-[A-Z0-9]+$/, "GA_MEASUREMENT_ID must look like G-XXXXXXXXXX"),
    // Ad measurement (owner, 2026-12-06): loaded only after the visitor
    // allows it (`app/lib/ad-pixels.ts`), never in test.
    META_PIXEL_ID: z
      .string({ error: "META_PIXEL_ID is required" })
      .regex(
        /^\d{10,20}$/,
        "META_PIXEL_ID is the pixel's number (digits only)",
      ),
    TIKTOK_PIXEL_ID: z
      .string({ error: "TIKTOK_PIXEL_ID is required" })
      .regex(
        /^[A-Z0-9]{10,30}$/,
        "TIKTOK_PIXEL_ID is the pixel's code (capital letters and digits)",
      ),
  })
  .superRefine((env, ctx) => {
    const hosted = env.APP_ENV === "production";
    // Paystack's key and address are Supabase's alone (owner, 2026-12-09):
    // the Edge Function `payments` holds them (supabase/functions/.env
    // locally, a project secret live), never the site.
    if (hosted && !env.RESEND_API_KEY?.startsWith("re_"))
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: `${env.APP_ENV} sends email through Resend: RESEND_API_KEY (re_…) is required`,
      });
    if (!hosted && !z.url().safeParse(env.MAILPIT_URL).success)
      ctx.addIssue({
        code: "custom",
        path: ["MAILPIT_URL"],
        message: `${env.APP_ENV} sends email to the local stack's Mailpit: MAILPIT_URL is required`,
      });
    if (!hosted && env.RESEND_API_KEY)
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: `${env.APP_ENV} must not send real email: leave RESEND_API_KEY out`,
      });
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** What the browser is given: public values only. */
export const CLIENT_KEYS = [
  "APP_ENV",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "POSTHOG_PROJECT_TOKEN",
  "POSTHOG_HOST",
  "GA_MEASUREMENT_ID",
  "META_PIXEL_ID",
  "TIKTOK_PIXEL_ID",
] as const satisfies readonly (keyof ServerEnv)[];

export type ClientEnv = Pick<ServerEnv, (typeof CLIENT_KEYS)[number]>;

export const clientEnvSchema = z.object({
  APP_ENV: z.enum(APP_ENVS),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  POSTHOG_PROJECT_TOKEN: z.string().min(1),
  POSTHOG_HOST: z.url(),
  GA_MEASUREMENT_ID: z.string().min(1),
  META_PIXEL_ID: z.string().min(1),
  TIKTOK_PIXEL_ID: z.string().min(1),
});

/** Every key the server reads, for `.env.example`'s parity test. */
export const SERVER_KEYS = Object.keys(
  serverEnvSchema.shape,
) as (keyof ServerEnv)[];

/**
 * Parses `source`, or throws one error that lists every problem, by name, so
 * a missing setting is fixed in one go.
 */
export function parseServerEnv(
  source: Record<string, string | undefined>,
): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (result.success) return result.data;
  const lines = result.error.issues.map(
    (issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`,
  );
  throw new Error(
    `DriveRush cannot start: its settings are not all here.\n${lines.join("\n")}\nEvery setting is described in .env.example.`,
  );
}

/** The browser's part of a checked server env. */
export function pickClientEnv(env: ServerEnv): ClientEnv {
  return Object.fromEntries(
    CLIENT_KEYS.map((key) => [key, env[key]]),
  ) as ClientEnv;
}
