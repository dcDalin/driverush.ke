/**
 * The check against Paystack (owner, 2026-12-15; hourly as queued jobs
 * since 2026-12-16, `ledger/functions/paystack_check.sql` and
 * `paystack_runs.sql`): the latest one for the console's Finance overview,
 * the run under way, and "Check now". Staff only; the database checks
 * private.is_staff. The read throws; "Check now" returns a Result.
 */
import { z } from "zod";

import { fail, ok, orThrow, type Result, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

const kes = z.coerce.number();

/** One thing that does not match; every field but the kind is optional. */
export const PaystackIssueSchema = z
  .object({
    kind: z.string(),
    reference: z.string().optional(),
    payout: z.string().optional(),
    payee: z.string().optional(),
    school: z.string().optional(),
    amount_kes: kes.optional(),
    expected_kes: kes.optional(),
    ours: z.string().optional(),
    theirs: z.string().optional(),
    paid_on: z.string().optional(),
    detail: z.string().optional(),
    count: z.number().optional(),
  })
  .loose();
export type PaystackIssue = z.infer<typeof PaystackIssueSchema>;

export const PaystackCheckSchema = z.object({
  checked_at: z.string(),
  window_from: z.string(),
  window_to: z.string(),
  paystack_payments: z.number().nullable(),
  paystack_balance_kes: kes.nullable(),
  books_at_paystack_kes: kes.nullable(),
  ok: z.boolean(),
  issues: z.array(PaystackIssueSchema),
  /** The Paystack business the key is for, and from when (none: always one). */
  business: z.string().nullable().optional(),
  business_since: z.string().nullable().optional(),
  /** The run it closed: the day's (a week of payments), hourly or manual. */
  kind: z.enum(["hourly", "daily", "manual"]).nullable().optional(),
  /** Schools whose payouts it asked Paystack about. */
  schools: z.number().nullable().optional(),
  /** A check under way now: how many of its jobs are left. */
  running: z
    .object({
      kind: z.string(),
      started_at: z.string(),
      total: z.number(),
      left: z.number(),
    })
    .nullable()
    .optional(),
});
export type PaystackCheck = z.infer<typeof PaystackCheckSchema>;

/** The latest check, or null before the first. */
export async function getPaystackCheck(
  supabase: TypedSupabaseClient,
): Promise<PaystackCheck | null> {
  const value = orThrow(await supabase.rpc("admin_paystack_check"));
  return value === null ? null : PaystackCheckSchema.parse(value);
}

/**
 * "Check now": starts a check (or answers for the one under way) and wakes
 * the payments function to work through its jobs.
 */
export async function runPaystackCheck(
  supabase: TypedSupabaseClient,
): Promise<Result<true>> {
  const result = toResult(await supabase.rpc("admin_run_paystack_check"));
  if (result.error) return result;
  return result.data
    ? ok(true)
    : fail("The payments jobs are not set up here, so nothing ran.");
}
