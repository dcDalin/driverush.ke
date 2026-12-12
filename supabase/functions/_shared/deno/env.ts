/**
 * The Edge Functions' settings, one zod schema each, checked before
 * anything runs: a missing or malformed one fails loudly in the log, never
 * half-works. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are given by the
 * platform; the rest are project secrets set by `npm run setup:production`
 * (hosted) or supabase/functions/.env (local).
 */
import { z } from "zod";

const platform = {
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
};

export const NotificationEmailsEnv = z.object({
  ...platform,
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
  /**
   * Web push (owner, 2026-12-12): the VAPID pair as a JSON JWK pair, and
   * who the push services may write to about it (mailto:). Without them a
   * push goes as an email instead.
   */
  VAPID_KEYS: z.string().startsWith("{").optional(),
  VAPID_SUBJECT: z
    .string()
    .regex(/^(mailto:|https:\/\/)/)
    .optional(),
});
export type NotificationEmailsEnv = z.infer<typeof NotificationEmailsEnv>;

/**
 * The `payments` function's (owner, 2026-12-09). PAYSTACK_API_BASE is the
 * local stand-in Paystack's address, honoured only on an address on this
 * computer (`paystackBase`) and refused beside a live key.
 */
export const PaymentsEnv = z
  .object({
    ...platform,
    /** Given by the platform: the return page's reads run as the learner. */
    SUPABASE_ANON_KEY: z.string().min(20),
    PAYSTACK_SECRET_KEY: z.string().regex(/^sk_(test|live)_\w+$/),
    PAYMENT_JOBS_SECRET: z.string().min(16),
    /** The site (https://driverush.ke): Paystack sends learners back there. */
    SITE_URL: z.url(),
    PAYSTACK_API_BASE: z.url().optional(),
  })
  .refine(
    (env) =>
      !(
        env.PAYSTACK_API_BASE && env.PAYSTACK_SECRET_KEY.startsWith("sk_live_")
      ),
    { path: ["PAYSTACK_API_BASE"], message: "not with a live key" },
  );
export type PaymentsEnv = z.infer<typeof PaymentsEnv>;

/** The settings, or the names of those missing or wrong (never their values). */
export function readEnv<S extends z.ZodType>(
  schema: S,
  source: Record<string, string | undefined>,
): { ok: true; env: z.infer<S> } | { ok: false; problems: string[] } {
  const parsed = schema.safeParse(source);
  if (parsed.success) return { ok: true, env: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map((i) => i.path.join(".")),
  };
}
