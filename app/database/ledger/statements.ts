/**
 * The money pages' figures, worked out in Postgres (owner, 2026-12-09:
 * Supabase does the work, the site presents): one read each, checked with
 * zod on the way in (the database answers jsonb). Reads throw.
 */
import { z } from "zod";

import { orThrow } from "../result";
import type { TypedSupabaseClient } from "../types";

const kes = z.coerce.number();

const JOURNAL_KINDS = [
  "sale",
  "recognition",
  "payout",
  "refund",
  "chargeback",
  "adjustment",
  "reversal",
] as const;

const StatementRowSchema = z.object({
  id: z.string(),
  date: z.string(),
  kind: z.enum(JOURNAL_KINDS),
  learner: z.string(),
  branchId: z.string().nullable(),
  paid: kes,
  driverushFee: kes,
  paystackFee: kes,
  toYou: kes,
  toBank: kes,
  /** A learner who joined by themselves also paid DriveRush this (owner, 2026-12-05). */
  selfEnrolFee: kes,
});

export const StatementSchema = z.object({
  opening: kes,
  closing: kes,
  rows: z.array(StatementRowSchema),
  totals: z.object({
    sold: z.number().int(),
    paid: kes,
    driverushFee: kes,
    paystackFee: kes,
    toYou: kes,
    toBank: kes,
  }),
  byBranch: z.array(
    z.object({
      branchId: z.string().nullable(),
      sold: z.number().int(),
      paid: kes,
      toYou: kes,
    }),
  ),
});

export type Statement = z.infer<typeof StatementSchema>;
export type StatementRow = z.infer<typeof StatementRowSchema>;

/** A school's month on its Money page (null before its first sale). */
export async function getSchoolStatement(
  supabase: TypedSupabaseClient,
  schoolId: string,
  month: string,
): Promise<Statement | null> {
  const value = orThrow(
    await supabase.rpc("school_statement", {
      p_school_id: schoolId,
      p_month: month,
    }),
  );
  return value === null ? null : StatementSchema.parse(value);
}

const SettlementSchema = z.object({
  id: z.string(),
  paystack_id: z.coerce.string(),
  school_id: z.string().nullable(),
  school: z.string().nullable(),
  amount_kes: kes,
  fees_kes: kes,
  expected_kes: kes.nullable(),
  settled_on: z.string(),
  status: z.string(),
  posted: z.boolean(),
});

export const FinanceOverviewSchema = z.object({
  balanced: z.boolean(),
  figures: z.object({
    sold: kes,
    earnedPasses: kes,
    earnedFees: kes,
    refunds: kes,
    fees: kes,
    chargebacks: kes,
    unearned: kes,
    atPaystack: kes,
    bank: kes,
  }),
  mismatched: z.array(SettlementSchema),
});

export type FinanceFigures = z.infer<typeof FinanceOverviewSchema>;

/** The console's Finance overview for a month (null before DriveRush's first entry). */
export async function getFinanceOverview(
  supabase: TypedSupabaseClient,
  month: string,
): Promise<FinanceFigures | null> {
  const value = orThrow(
    await supabase.rpc("finance_overview", { p_month: month }),
  );
  return value === null ? null : FinanceOverviewSchema.parse(value);
}
