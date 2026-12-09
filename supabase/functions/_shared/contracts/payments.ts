/**
 * What the Edge Function `payments` takes and answers, route by route
 * (owner, 2026-12-09): one zod schema each, used by the function to check
 * what comes in and by every caller (the site, the end-to-end tests) to read
 * what comes back. pg_cron's calls send the jobs body as JSON; the site
calls /confirm with the learner's session; Paystack calls /webhook.
 */
import { z } from "zod";

// ── /jobs (pg_cron, with the jobs secret) ─────────────────────────────

/** reconcile: pending payments due a check; daily: Paystack's payouts. */
export const JobsRequest = z.discriminatedUnion("task", [
  z.object({ task: z.literal("reconcile") }).strict(),
  z.object({ task: z.literal("daily") }).strict(),
]);
export type JobsRequest = z.infer<typeof JobsRequest>;

export const ReconcileResult = z.object({
  task: z.literal("reconcile"),
  checked: z.number().int().nonnegative(),
  paid: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  waiting: z.number().int().nonnegative(),
  problems: z.number().int().nonnegative(),
});
export type ReconcileResult = z.infer<typeof ReconcileResult>;

export const DailyResult = z.object({
  task: z.literal("daily"),
  /** Payouts recorded or brought up to date. */
  imported: z.number().int().nonnegative(),
  /** Payouts already recorded as paid out, left alone. */
  known: z.number().int().nonnegative(),
  problems: z.number().int().nonnegative(),
});
export type DailyResult = z.infer<typeof DailyResult>;

export const JobsResult = z.discriminatedUnion("task", [
  ReconcileResult,
  DailyResult,
]);
export type JobsResult = z.infer<typeof JobsResult>;

// ── /confirm (the return page, as the learner) ────────────────────────

/** Our payment references: dr_ then letters, digits and underscores. */
export const PaymentReference = z.string().regex(/^dr_[A-Za-z0-9_]{1,64}$/);

export const ConfirmRequest = z
  .object({ reference: PaymentReference })
  .strict();
export type ConfirmRequest = z.infer<typeof ConfirmRequest>;

/**
 * How the learner's payment stands once Paystack was asked: paid (the pass
 * runs), failed (try again), waiting (Paystack has not decided, or could not
 * be asked), problem (paid, but our side refused it: staff look), refunded.
 */
export const ConfirmResult = z.object({
  outcome: z.enum(["paid", "failed", "waiting", "problem", "refunded"]),
});
export type ConfirmResult = z.infer<typeof ConfirmResult>;

// ── /webhook (Paystack, signed) answers with a status and no body ─────

/** Every refusal the function gives: a word, never a detail. */
export const Refusal = z.object({
  error: z.enum(["method", "unauthorised", "body", "not_found", "settings"]),
});
export type Refusal = z.infer<typeof Refusal>;
