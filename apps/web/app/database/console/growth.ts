/**
 * How DriveRush turns learners into paying ones (owner, 2026-12-03: "we need
 * to see how everything is doing, how well we are converting users to
 * paid"), for staff: the funnel, offers by surface, buyers by channel,
 * checkouts, schools, and money by month
 * (`supabase/schemas/progress/functions/value_reports.sql`). Staff only;
 * reads throw.
 */
import { orThrow } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

/** Where an offer was shown, as `offer_shown` events say (`OfferSurface`). */
export const OFFER_SURFACES = [
  "board_wall",
  "lesson_wall",
  "signs_limit",
  "level_done",
  "chapter_done",
  "streak",
  "invite",
] as const;
export type OfferSurfaceName = (typeof OFFER_SURFACES)[number];

/** How a buyer came. */
export const BUYER_CHANNELS = [
  "school_invite",
  "school_bulk",
  "school_code",
  "friend",
  // The ad or campaign that first brought them (owner, 2026-12-06).
  "ads_meta",
  "ads_tiktok",
  "campaign",
  "direct",
] as const;
export type BuyerChannel = (typeof BUYER_CHANNELS)[number];

export type Funnel = {
  signups: number;
  started: number;
  offered: number;
  checkout: number;
  paid: number;
  /** Median days from sign-up to the first payment; null: nobody paid. */
  median_days_to_pay: number | null;
};

export type GrowthSchool = {
  school_id: string;
  name: string;
  slug: string;
  status: string;
  students: number;
  passes: number;
  revenue_kes: number;
  driverush_kes: number;
  /** The school's deal in force: the percentage of each pass DriveRush keeps. */
  deal_percent: number;
  last_active_at: string | null;
};

export type Conversion = {
  days: number;
  funnel: Funnel;
  surfaces: { surface: OfferSurfaceName; shown: number; bought_7d: number }[];
  channels: {
    channel: BuyerChannel;
    buyers: number;
    passes: number;
    revenue_kes: number;
  }[];
  /** Sign-ups and buyers by the campaign that first brought them. */
  campaigns: {
    source: string;
    campaign: string;
    channel: BuyerChannel;
    signups: number;
    buyers: number;
  }[];
  checkouts: { started: number; paid: number; waiting: number; failed: number };
  schools: GrowthSchool[];
};

type MonthColumns = FunctionReturns<"admin_revenue_months">[number];

export type RevenueMonthAll = Omit<MonthColumns, "avg_school_cut"> & {
  /** Null in a month with no school pass. */
  avg_school_cut: number | null;
};

export async function getConversion(
  supabase: TypedSupabaseClient,
  days: number,
): Promise<Conversion> {
  const data = orThrow(
    await supabase.rpc("admin_conversion", { p_days: days }),
  );
  return data as unknown as Conversion;
}

export async function getRevenueMonthsAll(
  supabase: TypedSupabaseClient,
  months = 6,
): Promise<RevenueMonthAll[]> {
  const rows = orThrow(
    await supabase.rpc("admin_revenue_months", { p_months: months }),
  );
  return rows as RevenueMonthAll[];
}
