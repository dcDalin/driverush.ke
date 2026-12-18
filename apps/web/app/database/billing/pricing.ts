/**
 * Prices the DriveRush su runs (owner, 2026-12-06): the own passes' list
 * prices, the school pass's terms, price offers (the launch's KES 10 month)
 * and free time for a learner, and DriveRush's own audit trail of all of it.
 * The database checks the su again (private.is_su). Reads throw, writes
 * return a `Result`.
 */
import { DEAL_PERCENT_DEFAULT } from "~/schemas/billing";

import { orThrow, type Result, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

/** The terms of a school pass, from the plan's limits. */
export type SchoolPassTerms = {
  selfEnrolFeeKes: number;
  selfEnrolCoverKes: number;
  /** A new school's deal: the percentage of each pass DriveRush keeps. */
  defaultPercent: number;
  /** The lowest price any school may set. */
  minSchoolPriceKes: number;
  dealMonths: number;
};

export type PricingPlan = {
  id: string;
  code: string;
  name: string;
  price_kes: number;
  period: string;
};

export type PriceOffer = {
  id: string;
  plan_id: string;
  price_kes: number;
  label: string;
  starts_at: string;
  ends_at: string | null;
  stopped_at: string | null;
  created_at: string;
};

export type PlatformAuditEvent = {
  id: string;
  action: string;
  actor_id: string | null;
  subject_user_id: string | null;
  detail: Record<string, unknown>;
  occurred_at: string;
};

const num = (v: unknown, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** The own passes (staff read all plans) and the school pass's terms. */
export async function getPricing(supabase: TypedSupabaseClient): Promise<{
  plans: PricingPlan[];
  terms: SchoolPassTerms;
}> {
  const rows = orThrow(
    await supabase
      .from("plans")
      .select("id, code, name, price_kes, period, limits")
      .in("code", ["learner_pass", "learner_pass_3m", "school_pass"]),
  );
  const school = rows.find((r) => r.code === "school_pass");
  const limits = (school?.limits ?? {}) as Record<string, unknown>;
  return {
    plans: rows
      .filter((r) => r.code !== "school_pass")
      .map(({ limits: _limits, period, ...r }) => ({
        ...r,
        period: String(period),
      }))
      .sort((a, b) => a.price_kes - b.price_kes),
    terms: {
      selfEnrolFeeKes: num(limits.self_enrol_fee_kes, 0),
      selfEnrolCoverKes: num(limits.self_enrol_paystack_cover_kes, 0),
      defaultPercent: num(limits.default_percent, DEAL_PERCENT_DEFAULT),
      minSchoolPriceKes: num(limits.min_school_price_kes, 100),
      dealMonths: num(limits.deal_months, 6),
    },
  };
}

/** Every price offer, newest first (staff read). */
export async function listPriceOffers(
  supabase: TypedSupabaseClient,
): Promise<PriceOffer[]> {
  return orThrow(
    await supabase
      .from("price_offers")
      .select(
        "id, plan_id, price_kes, label, starts_at, ends_at, stopped_at, created_at",
      )
      .order("starts_at", { ascending: false })
      .limit(50),
  );
}

/** DriveRush's own audit trail, newest first (su read). */
export async function listPlatformAudit(
  supabase: TypedSupabaseClient,
  limit = 30,
): Promise<PlatformAuditEvent[]> {
  const rows = orThrow(
    await supabase
      .from("platform_audit_events")
      .select("id, action, actor_id, subject_user_id, detail, occurred_at")
      .order("occurred_at", { ascending: false })
      .limit(limit),
  );
  return rows.map((r) => ({
    ...r,
    detail: (r.detail ?? {}) as Record<string, unknown>,
  }));
}

/** su: an own pass's list price. */
export async function setPlanPrice(
  supabase: TypedSupabaseClient,
  code: string,
  priceKes: number,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("admin_set_plan_price", {
      p_code: code,
      p_price_kes: priceKes,
    }),
  ) as Result<null>;
}

/** su: the school pass's terms. */
export async function setSchoolPassTerms(
  supabase: TypedSupabaseClient,
  terms: SchoolPassTerms,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("admin_set_school_pass_terms", {
      p_self_enrol_fee_kes: terms.selfEnrolFeeKes,
      p_self_enrol_cover_kes: terms.selfEnrolCoverKes,
      p_default_percent: terms.defaultPercent,
      p_min_school_price_kes: terms.minSchoolPriceKes,
      p_deal_months: terms.dealMonths,
    }),
  ) as Result<null>;
}

/** su: a price offer on an own pass. Instants in, the offer's id out. */
export async function createPriceOffer(
  supabase: TypedSupabaseClient,
  input: {
    code: string;
    priceKes: number;
    label: string;
    startsAt: string | null;
    endsAt: string | null;
  },
): Promise<Result<string | null>> {
  return toResult(
    await supabase.rpc("admin_create_price_offer", {
      p_plan_code: input.code,
      p_price_kes: input.priceKes,
      p_label: input.label,
      p_starts_at: input.startsAt ?? undefined,
      p_ends_at: input.endsAt ?? undefined,
    }),
  );
}

/** su: stops an offer now. */
export async function stopPriceOffer(
  supabase: TypedSupabaseClient,
  offerId: string,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("admin_stop_price_offer", { p_offer_id: offerId }),
  ) as Result<null>;
}

/** su: free time on a learner's own track, after what runs. */
export async function grantTime(
  supabase: TypedSupabaseClient,
  input: { userId: string; months: number; days: number; note: string },
): Promise<Result<string | null>> {
  return toResult(
    await supabase.rpc("admin_grant_time", {
      p_user_id: input.userId,
      p_months: input.months,
      p_days: input.days,
      p_note: input.note,
    }),
  );
}
