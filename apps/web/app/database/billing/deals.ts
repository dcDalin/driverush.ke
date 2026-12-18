/**
 * A school's deals with DriveRush (owner, 2026-12-03; a percentage since
 * 2026-12-06): the percentage of each pass through the school DriveRush
 * keeps, for a term. Staff set them
 * (`setSchoolDeal`, and the first with the school itself), the server marks
 * a deal's notice sent (`markDealNotified`), the owner says they read it
 * (`acknowledgeDeal`). The school's owner and admins and staff read them
 * (row level security). Reads throw, writes return a `Result`.
 */
import { DEAL_PERCENT_DEFAULT } from "~/schemas/billing";

import { orThrow, toResult } from "../result";
import type { Database, TypedSupabaseClient } from "../types";

export type SchoolDeal = Pick<
  Database["public"]["Tables"]["school_deals"]["Row"],
  | "id"
  | "school_id"
  | "driverush_percent"
  | "live_percent"
  | "starts_on"
  | "ends_on"
  | "note"
  | "created_at"
  | "notified_at"
  | "acknowledged_at"
>;

const COLUMNS =
  "id, school_id, driverush_percent, live_percent, starts_on, ends_on, note, created_at, notified_at, acknowledged_at";

/** Every deal of the school, newest first (the one in force is `currentDeal`). */
export async function listSchoolDeals(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<SchoolDeal[]> {
  return orThrow(
    await supabase
      .from("school_deals")
      .select(COLUMNS)
      .eq("school_id", schoolId)
      .order("starts_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
  );
}

/** One deal, if the caller may read it. */
export async function getSchoolDeal(
  supabase: TypedSupabaseClient,
  dealId: string,
): Promise<SchoolDeal | null> {
  return orThrow(
    await supabase
      .from("school_deals")
      .select(COLUMNS)
      .eq("id", dealId)
      .maybeSingle(),
  );
}

/** Staff: a new deal. Returns its id. */
export async function setSchoolDeal(
  supabase: TypedSupabaseClient,
  input: {
    schoolId: string;
    /** The percentage of each pass's price DriveRush keeps (10 to 50). */
    percent: number;
    /** YYYY-MM-DD, today or later; today when left out. */
    startsOn?: string;
    months: number;
    note?: string | null;
  },
) {
  return toResult(
    await supabase.rpc("admin_set_school_deal", {
      p_school_id: input.schoolId,
      p_percent: input.percent,
      p_starts_on: input.startsOn || undefined,
      p_months: input.months,
      p_note: input.note || undefined,
    }),
  );
}

/** Staff (the server, after the email went): the deal's notice was sent. */
export async function markDealNotified(
  supabase: TypedSupabaseClient,
  dealId: string,
) {
  return toResult(
    await supabase.rpc("admin_mark_deal_notified", { p_deal_id: dealId }),
  );
}

/** The owner accepts the deal (until then, no new students). */
export async function acknowledgeDeal(
  supabase: TypedSupabaseClient,
  dealId: string,
) {
  return toResult(
    await supabase.rpc("school_acknowledge_deal", { p_deal_id: dealId }),
  );
}

/**
 * The school_pass plan's terms: the lowest price any school may set, a
 * deal's term and a new school's percentage.
 */
export async function getDealTerms(supabase: TypedSupabaseClient): Promise<{
  minPriceKes: number;
  months: number;
  defaultPercent: number;
}> {
  const row = orThrow(
    await supabase
      .from("plans")
      .select("limits")
      .eq("code", "school_pass")
      .maybeSingle(),
  );
  const limits = (row?.limits ?? {}) as Record<string, unknown>;
  const num = (v: unknown, fallback: number) =>
    typeof v === "number" ? v : fallback;
  return {
    minPriceKes: num(limits.min_school_price_kes, 100),
    months: num(limits.deal_months, 6),
    defaultPercent: num(limits.default_percent, DEAL_PERCENT_DEFAULT),
  };
}
