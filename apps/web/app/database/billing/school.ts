/**
 * A school's side of the passes, as the signed-in team member: its code and
 * price, setting the price (owner), and what it earned (by branch for
 * admins). Staff change a school's code (`setSchoolPayments`) and see every
 * payment; a bank (sent, set or reviewed) is a Paystack change, Supabase's
 * (`paystack-changes.ts`). Reads throw, writes return a `Result`.
 */
import { capCount, type CappedCount } from "~/lib/list-count";

import { orThrow, toResult } from "../result";
import type { Database, TypedSupabaseClient } from "../types";

type Fn<N extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][N]["Returns"];

export type SchoolPassInfo = Fn<"school_pass_info">[number];

export async function getSchoolPassInfo(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<SchoolPassInfo | null> {
  const rows = orThrow(
    await supabase.rpc("school_pass_info", { p_school_id: schoolId }),
  );
  return rows[0] ?? null;
}

export type EarningRow = {
  payment_id: string;
  paid_at: string;
  learner_email: string | null;
  branch_id: string | null;
  branch_name: string | null;
  price_kes: number;
  school_share_kes: number;
  status: "pending" | "succeeded" | "failed" | "refunded";
  driverush_share_kes: number;
  /** Paystack's fee, paid from the school's share (bearer: subaccount). */
  fee_kes: number;
  /** What reaches the school's bank: its share less Paystack's fee. */
  net_kes: number;
  /**
   * What the learner also paid DriveRush for joining by themselves (owner,
   * 2026-12-05): never the school's, never taken from its share. 0 if the
   * school brought them. `price_kes` is the school's own price either way.
   */
  self_enrol_fee_kes: number;
};

/**
 * The owner takes back the bank still waiting for DriveRush's check; the
 * database marks the school, and its subaccount is switched off on Paystack.
 */
export async function withdrawBank(
  supabase: TypedSupabaseClient,
  schoolId: string,
) {
  return toResult(
    await supabase.rpc("school_withdraw_bank", { p_school_id: schoolId }),
  );
}

export type SchoolBankRules = Fn<"school_bank_rules">[number];

/**
 * How often the school's bank may change (owner, 2026-12-19): when the live
 * bank went live, sends left in 30 days, an early change DriveRush allowed,
 * and why a new bank would be refused now and from when it would not be.
 * The owner, the school's admins and staff.
 */
export async function getSchoolBankRules(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<SchoolBankRules | null> {
  const rows = orThrow(
    await supabase.rpc("school_bank_rules", { p_school_id: schoolId }),
  );
  return rows[0] ?? null;
}

/** Staff: allow the school an early bank change for 7 days, with a reason. */
export async function allowBankChange(
  supabase: TypedSupabaseClient,
  input: { schoolId: string; note: string },
) {
  return toResult(
    await supabase.rpc("admin_allow_bank_change", {
      p_school_id: input.schoolId,
      p_note: input.note,
    }),
  );
}

export type SubaccountToVerify = Fn<"admin_subaccounts_to_verify">[number];

/**
 * Staff: every live or waiting subaccount Paystack still needs someone to
 * Verify on its dashboard (its first payout waits for that; no API can),
 * live banks first. One list instead of a visit to each school.
 */
export async function listSubaccountsToVerify(
  supabase: TypedSupabaseClient,
): Promise<SubaccountToVerify[]> {
  return orThrow(await supabase.rpc("admin_subaccounts_to_verify"));
}

export async function setPassPrice(
  supabase: TypedSupabaseClient,
  schoolId: string,
  priceKes: number,
) {
  return toResult(
    await supabase.rpc("school_set_pass_price", {
      p_school_id: schoolId,
      p_price_kes: priceKes,
    }),
  );
}

/**
 * Staff: the school's code and (when given) a bank already checked with the
 * school, live at once. Returns the subaccount it replaced, to switch off.
 */
export async function setSchoolPayments(
  supabase: TypedSupabaseClient,
  input: {
    schoolId: string;
    code: string;
    subaccountCode: string | null;
    bankLabel: string | null;
    accountName: string | null;
  },
) {
  return toResult(
    await supabase.rpc("admin_set_school_payments", {
      p_school_id: input.schoolId,
      p_code: input.code,
      p_subaccount_code: input.subaccountCode ?? "",
      p_bank_label: input.bankLabel ?? "",
      p_account_name: input.accountName ?? "",
      p_is_active: true,
    }),
  );
}

/**
 * Every Paystack subaccount made for a school, as DriveRush last saw it
 * (owner, 2026-12-11; `school_subaccounts`): what it should be (live,
 * waiting or retired, on or off, the deal's split) next to what Paystack
 * held at the last check, and what was put right. Staff only.
 */
export type SchoolSubaccount = Fn<"admin_school_subaccounts">[number];

export async function listSchoolSubaccounts(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<SchoolSubaccount[]> {
  return orThrow(
    await supabase.rpc("admin_school_subaccounts", { p_school_id: schoolId }),
  );
}

export type BankRequest = Fn<"admin_list_bank_requests">[number];

/** Staff: banks owners asked for, oldest first. */
export async function listBankRequests(
  supabase: TypedSupabaseClient,
): Promise<BankRequest[]> {
  return orThrow(await supabase.rpc("admin_list_bank_requests"));
}

export const PAYMENTS_PAGE_SIZE = 25;

export type PaymentRow = Fn<"admin_list_payments">[number];

/** Staff: one page of every payment. */
export async function listPayments(
  supabase: TypedSupabaseClient,
  filters: { q: string; status: string; page: number },
): Promise<{ rows: PaymentRow[] } & CappedCount> {
  const rows = orThrow(
    await supabase.rpc("admin_list_payments", {
      p_search: filters.q,
      p_status: filters.status === "any" ? "" : filters.status,
      p_limit: PAYMENTS_PAGE_SIZE,
      p_offset: (filters.page - 1) * PAYMENTS_PAGE_SIZE,
    }),
  );
  return { rows, ...capCount(Number(rows[0]?.total ?? 0)) };
}

export type PaymentTotals = Fn<"admin_payment_totals">[number];

/** Staff: this month's and last month's money. */
export async function getPaymentTotals(
  supabase: TypedSupabaseClient,
): Promise<PaymentTotals[]> {
  return orThrow(await supabase.rpc("admin_payment_totals"));
}

/** Staff: every school's payment settings, by school id. */
export async function listSchoolPaymentSettings(
  supabase: TypedSupabaseClient,
): Promise<
  Map<
    string,
    {
      code: string;
      price_kes: number;
      bank_label: string | null;
      ready: boolean;
    }
  >
> {
  const rows = orThrow(
    await supabase
      .from("school_payment_settings")
      .select(
        "school_id, code, price_kes, bank_label, is_active, paystack_subaccount_code",
      ),
  );
  return new Map(
    rows.map((row) => [
      row.school_id,
      {
        code: String(row.code),
        price_kes: row.price_kes,
        bank_label: row.bank_label,
        ready: row.is_active && row.paystack_subaccount_code !== null,
      },
    ]),
  );
}

/** This month and last month's earnings, in Nairobi's calendar. */
export type EarningsTotals = {
  thisMonth: { kes: number; learners: number };
  lastMonth: { kes: number; learners: number };
};

/** What a school's earnings panel shows: its latest payments and the totals. */
export type Earnings = { rows: EarningRow[]; totals: EarningsTotals };

/** The most payments the list shows. */
export const EARNINGS_SHOWN = 50;

/**
 * A school's earnings panel in two small reads at once: its latest payments
 * (since the start of last month, at most `EARNINGS_SHOWN`) and this month's
 * and last month's totals, added up by the database
 * (`school_earnings_totals`; owner, 2026-12-09).
 */
export async function getSchoolEarnings(
  supabase: TypedSupabaseClient,
  schoolId: string,
  from: string,
): Promise<Earnings> {
  const [rows, totals] = await Promise.all([
    supabase
      .rpc("school_earnings", { p_school_id: schoolId, p_from: from })
      .limit(EARNINGS_SHOWN)
      .then(orThrow),
    supabase
      .rpc("school_earnings_totals", { p_school_id: schoolId })
      .single()
      .then(orThrow),
  ]);
  return {
    rows,
    totals: {
      thisMonth: {
        kes: Number(totals.this_month_kes),
        learners: totals.this_month_learners,
      },
      lastMonth: {
        kes: Number(totals.last_month_kes),
        learners: totals.last_month_learners,
      },
    },
  };
}
