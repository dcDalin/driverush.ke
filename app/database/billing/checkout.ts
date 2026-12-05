/**
 * A learner buying a pass, as the learner (row level security and the
 * functions' guards apply): the offers they can take, starting a payment, and
 * reading their own payment back. The money itself is Paystack's
 * (`~/lib/payments/`). Reads throw, writes return a `Result`.
 */
import { fail, ok, orThrow, type Result, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

export type PassPlan = "learner_pass" | "school_pass" | "learner_extension";

export type PlanPrice = {
  code: PassPlan;
  price_kes: number;
  days: number;
  /**
   * The school pass's self-enrolment fee (owner, 2026-12-05): what a learner
   * the school did not bring pays on top of its price. 0 on other plans.
   */
  self_enrol_fee_kes: number;
};

/** The public price of each pass (the school pass's price is the school's). */
export async function listPassPlans(
  supabase: TypedSupabaseClient,
): Promise<PlanPrice[]> {
  const rows = orThrow(
    await supabase
      .from("plans")
      .select("code, price_kes, period, limits")
      .in("code", ["learner_pass", "school_pass", "learner_extension"]),
  );
  return rows.map((row) => ({
    code: row.code as PassPlan,
    price_kes: row.price_kes,
    days: daysOf(String(row.period)),
    self_enrol_fee_kes: selfEnrolFeeOf(row.limits),
  }));
}

function selfEnrolFeeOf(limits: unknown): number {
  const fee =
    limits && typeof limits === "object" && "self_enrol_fee_kes" in limits
      ? Number(limits.self_enrol_fee_kes)
      : 0;
  return Number.isFinite(fee) && fee > 0 ? fee : 0;
}

/**
 * What DriveRush keeps of a school's pass is the school's own deal (owner,
 * 2026-12-03), so it comes with each school's offer (`shareOf`), never from
 * the plan.
 */
export function shareOf(offer: { driverush_share_kes: number }): number {
  return offer.driverush_share_kes;
}

/** Postgres prints `interval '60 days'` as "60 days" (or "1 mon"). */
function daysOf(period: string): number {
  const days = /(\d+)\s+day/.exec(period);
  if (days) return Number(days[1]);
  const months = /(\d+)\s+mon/.exec(period);
  return months ? Number(months[1]) * 30 : 0;
}

export type SchoolOffer = {
  school_id: string;
  school_name: string;
  school_slug: string;
  price_kes: number;
  /** What DriveRush keeps of it: the school's deal in force. */
  driverush_share_kes: number;
  branches: { id: string; name: string; town: string | null }[];
  /**
   * The self-enrolment fee this learner pays on top of the price (owner,
   * 2026-12-05): 0 when the school invited or enrolled them.
   */
  self_enrol_fee_kes: number;
  /** The logo's path in the school-media bucket. */
  logo: string | null;
};

/** A school's offer from its code, or null if the code takes no payments. */
export async function passSchoolByCode(
  supabase: TypedSupabaseClient,
  code: string,
): Promise<SchoolOffer | null> {
  const rows = orThrow(
    await supabase.rpc("pass_school_by_code", { p_code: code }),
  );
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    branches: Array.isArray(row.branches)
      ? (row.branches as SchoolOffer["branches"])
      : [],
  };
}

export type MyPassOffer = {
  school_id: string;
  school_name: string;
  code: string;
  price_kes: number;
  /** What DriveRush keeps of it: the school's deal in force. */
  driverush_share_kes: number;
  branch_id: string;
  branch_name: string;
  /** Enrolled with this school already (else it is waiting for them). */
  linked: boolean;
  /** The invite or enrolment: what the checkout pays for. */
  link_id: string;
  /** Their track for this school, if they ever paid it. */
  track_id: string | null;
  /** When that track's passes run out (past once ended). */
  track_ends_at: string | null;
  /** The self-enrolment fee a renewal carries (a learner who joined by themselves). */
  self_enrol_fee_kes: number;
};

/** The schools the learner can pay through without a code: invites and enrolments. */
export async function listMyPassOffers(
  supabase: TypedSupabaseClient,
): Promise<MyPassOffer[]> {
  return orThrow(await supabase.rpc("my_pass_offers")) as MyPassOffer[];
}

export type StartedCheckout = {
  payment_id: string;
  reference: string;
  amount_kes: number;
  email: string;
  school_id: string | null;
  school_name: string | null;
  /** Set when this is a try of the last 30 minutes, still waiting: its page. */
  checkout_url: string | null;
};

/** A pending payment for the caller, amounts worked out by the database. */
export async function startPassCheckout(
  supabase: TypedSupabaseClient,
  input: {
    plan: PassPlan;
    linkId?: string;
    schoolCode?: string;
    branchId?: string;
  },
): Promise<Result<StartedCheckout>> {
  const result = toResult(
    await supabase.rpc("start_pass_checkout", {
      p_plan_code: input.plan,
      p_link_id: input.linkId || undefined,
      p_school_code: input.schoolCode || undefined,
      p_branch_id: input.branchId || undefined,
    }),
  );
  if (result.error !== null) return fail(result.error);
  const row = result.data?.[0];
  return row
    ? ok(row as StartedCheckout)
    : fail("Something went wrong. Try again.");
}

export type MyPayment = {
  id: string;
  status: "pending" | "succeeded" | "failed" | "refunded";
  amount_kes: number;
  school_id: string | null;
};

/** The caller's own payment by our reference (row level security: payer only). */
export async function getMyPayment(
  supabase: TypedSupabaseClient,
  reference: string,
): Promise<MyPayment | null> {
  return orThrow(
    await supabase
      .from("payments")
      .select("id, status, amount_kes, school_id")
      .eq("provider", "paystack")
      .eq("provider_ref", reference)
      .maybeSingle(),
  );
}

/** A school that takes payments, as the /pass search lists it. */
export type PassSchoolHit = {
  school_id: string;
  school_name: string;
  code: string;
  towns: string[];
  /** The logo's path in the school-media bucket. */
  logo: string | null;
};

/**
 * Schools that take payments whose name or code matches, at most 8 (owner,
 * 2026-12-05: the school search on /pass). No price: it shows once picked.
 */
export async function searchPassSchools(
  supabase: TypedSupabaseClient,
  query: string,
): Promise<PassSchoolHit[]> {
  return orThrow(
    await supabase.rpc("pass_school_search", { p_query: query }),
  ) as PassSchoolHit[];
}
