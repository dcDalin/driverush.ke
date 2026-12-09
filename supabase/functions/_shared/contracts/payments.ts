/**
 * What the Edge Function `payments` takes and answers, route by route
 * (owner, 2026-12-09): one zod schema each, used by the function to check
 * what comes in and by every caller (the site, the end-to-end tests) to read
 * what comes back. pg_cron's calls send the jobs body as JSON.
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

/** Every refusal the function gives: a word, never a detail. */
export const Refusal = z.object({
  error: z.enum(["method", "unauthorised", "body", "not_found", "settings"]),
});
export type Refusal = z.infer<typeof Refusal>;
