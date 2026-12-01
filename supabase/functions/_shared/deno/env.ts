/**
 * An Edge Function's settings, checked with zod before anything runs: a
 * missing or malformed one fails loudly in the log, never half-works.
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are given by the platform;
 * the rest are `supabase secrets set` (hosted, in the deploy) or
 * `[edge_runtime.secrets]` in supabase/config.toml (local).
 */
import { z } from "zod";

export const NotificationEmailsEnv = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  NOTIFICATION_EMAILS_SECRET: z.string().min(16),
  EMAIL_TOKEN_SECRET: z.string().min(32),
  /** Where the site is, for the email's links (https://driverush.ke). */
  SITE_URL: z.url(),
  RESEND_API_KEY: z
    .string()
    .regex(/^re_\w+$/)
    .optional(),
  MAILPIT_URL: z.url().optional(),
  EMAIL_FROM: z.string().min(3).optional(),
});
export type NotificationEmailsEnv = z.infer<typeof NotificationEmailsEnv>;

/** The settings, or the names of those missing or wrong (never their values). */
export function readEnv(
  source: Record<string, string | undefined>,
):
  { ok: true; env: NotificationEmailsEnv } | { ok: false; problems: string[] } {
  const parsed = NotificationEmailsEnv.safeParse(source);
  if (parsed.success) return { ok: true, env: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map((i) => i.path.join(".")),
  };
}
