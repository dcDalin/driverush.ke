/**
 * Unit economics for the su (owner, 2026-12-10: "we want to obsess over our
 * unit economics so we can properly grow"): the raw figures per customer
 * category (direct learners, driving schools), the spend the su types in,
 * its categories and the targets. The ratios are worked out from these in
 * `app/lib/console/unit-economics.ts`
 * (`supabase/schemas/economics/functions/`). su only; reads throw, writes
 * return a `Result`.
 */
import { orThrow, type Result, toResult } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

/** How a direct learner first came (spend categories can carry one). */
export const LEARNER_CHANNELS = [
  "ads_meta",
  "ads_tiktok",
  "campaign",
  "friend",
  "direct",
] as const;
export type LearnerChannel = (typeof LEARNER_CHANNELS)[number];

export const SEGMENTS = ["learners", "schools"] as const;
export type Segment = (typeof SEGMENTS)[number];

export type Movements = {
  new: number;
  reactivated: number;
  expansion: number;
  contraction: number;
  churned: number;
};

export type Cash = {
  at_list?: number;
  offer_lost?: number;
  paid?: number;
  school_share?: number;
  refunds?: number;
  refund_count?: number;
  fees?: number;
};

export type Abandoned = { people?: number; checkouts?: number; kes?: number };

export type Endings = {
  decided: number;
  pending: number;
  decided_months: number;
  renewed: number;
  renewed_list: number;
  churned: number;
  graduated: number;
  offer_decided: number;
  offer_renewed_list: number;
};

type SegmentBase = {
  mrr_start: number;
  mrr_end: number;
  accounts_start: number;
  accounts_end: number;
  movements: Movements;
  revenue: number;
  passes_sold: number;
  new_accounts: number;
  acq_own: number;
  acq_shared: number;
  run_own: number;
  run_shared: number;
  cash: Cash;
  abandoned: Abandoned;
};

export type LearnerWindow = SegmentBase & {
  fees: number;
  offer_passes: number;
  long_passes: number;
  paid_new_accounts: number;
  signups: number;
  endings: Endings;
  paid_spend: number;
};

export type SchoolWindow = SegmentBase & {
  lost_accounts: number;
  retained_mrr: number;
  code_joined_passes: number;
  self_enrol_kes: number;
  new_learners: number;
  handed_over: number;
  lost: { school_id: string; name: string; mrr_start: number }[];
};

export type EconWindow = {
  from: string;
  to: string;
  days: number;
  elapsed_days: number;
  split: {
    by: Allocation;
    acquisition_learners: number | null;
    running_learners: number | null;
  };
  learners: LearnerWindow;
  schools: SchoolWindow;
  shared: { acquisition: number; running: number };
};

export type EconMonth = EconWindow & { month: string };

export type Target = {
  segment: Segment;
  metric: string;
  direction: "higher" | "lower";
  target: number;
  floor: number;
  low: number | null;
};

export type UnitEconomics = {
  now: EconWindow;
  before: EconWindow;
  months: EconMonth[];
  targets: Target[];
  first_paid_at: string | null;
};

export type ChannelRow = {
  channel: LearnerChannel;
  spend: number;
  signups: number;
  new_accounts: number;
  accounts_end: number;
  mrr_end: number;
  revenue: number;
  fees: number;
  decided: number;
  decided_months: number;
  churned: number;
  graduated: number;
};

export type SchoolRow = {
  school_id: string;
  name: string;
  slug: string;
  status: string;
  mrr_start: number;
  mrr_end: number;
  revenue: number;
  passes: number;
  payers: number;
  code_joined: number;
  self_enrol_kes: number;
  lifetime_kes: number;
  first_earned_at: string | null;
  months_earning: number;
  deal_percent: number;
};

export type Cohort = {
  month: string;
  size: number;
  revenue: number;
  /** Accounts still paying 0 to 5 months on; null: not reached yet. */
  retained: (number | null)[];
};

export type Breakdown = {
  channels: ChannelRow[];
  schools: SchoolRow[];
  cohorts: { learners: Cohort[]; schools: Cohort[] };
};

export const PERSONAS = [
  "crammer",
  "graduate",
  "bargain",
  "steady",
  "lapsed",
  "other",
  "shopper",
  "browser",
] as const;
export type PersonaId = (typeof PERSONAS)[number];

export type PersonaFigures = {
  persona: PersonaId;
  accounts: number;
  payers: number;
  running: number;
  revenue: number;
  pass_months: number;
  renewers: number;
  median_days_to_pay: number | null;
  board_s: number;
  sign_s: number;
  theory_s: number;
  test_passed: number;
  test_failed: number;
  channels: Partial<Record<LearnerChannel, number>>;
};

export type Personas = { people: number; personas: PersonaFigures[] };

export type Pricing = "all" | "list" | "offer";
export type Allocation = "accounts" | "revenue" | "none";

export type EconFilters = {
  from: string;
  to: string;
  channel: LearnerChannel | null;
  school: string | null;
  pricing: Pricing;
  grace: number;
  alloc: Allocation;
};

export async function getUnitEconomics(
  supabase: TypedSupabaseClient,
  f: EconFilters,
): Promise<UnitEconomics> {
  const data = orThrow(
    await supabase.rpc("su_unit_economics", {
      p_from: f.from,
      p_to: f.to,
      p_channel: f.channel ?? undefined,
      p_school: f.school ?? undefined,
      p_pricing: f.pricing,
      p_grace: f.grace,
      p_alloc: f.alloc,
    }),
  );
  return data as unknown as UnitEconomics;
}

export async function getEconomicsBreakdown(
  supabase: TypedSupabaseClient,
  f: EconFilters,
): Promise<Breakdown> {
  const data = orThrow(
    await supabase.rpc("su_unit_economics_breakdown", {
      p_from: f.from,
      p_to: f.to,
      p_school: f.school ?? undefined,
      p_pricing: f.pricing,
      p_grace: f.grace,
    }),
  );
  return data as unknown as Breakdown;
}

export async function getCustomerPersonas(
  supabase: TypedSupabaseClient,
  f: EconFilters,
): Promise<Personas> {
  const data = orThrow(
    await supabase.rpc("su_customer_personas", {
      p_from: f.from,
      p_to: f.to,
      p_channel: f.channel ?? undefined,
      p_pricing: f.pricing,
    }),
  );
  return data as unknown as Personas;
}

export type CostCategory = FunctionReturns<"su_cost_categories">[number];
export type CostEntry = FunctionReturns<"su_cost_entries">[number];

export async function listCostCategories(
  supabase: TypedSupabaseClient,
): Promise<CostCategory[]> {
  return orThrow(await supabase.rpc("su_cost_categories"));
}

export async function listCostEntries(
  supabase: TypedSupabaseClient,
  from: string,
  to: string,
): Promise<CostEntry[]> {
  return orThrow(
    await supabase.rpc("su_cost_entries", { p_from: from, p_to: to }),
  );
}

export async function listEconomicsTargets(
  supabase: TypedSupabaseClient,
): Promise<Target[]> {
  const rows = orThrow(await supabase.rpc("su_economics_targets"));
  return rows.map((r) => ({
    segment: r.segment as Segment,
    metric: r.metric,
    direction: r.direction as Target["direction"],
    target: Number(r.target),
    floor: Number(r.floor),
    low: r.low === null ? null : Number(r.low),
  }));
}

export async function saveCostCategory(
  supabase: TypedSupabaseClient,
  input: {
    id: string | null;
    name: string;
    kind: "acquisition" | "running";
    segment: "learners" | "schools" | "shared";
    channel: LearnerChannel | null;
  },
): Promise<Result<string | null>> {
  return toResult(
    await supabase.rpc("su_save_cost_category", {
      // A new category has no id yet (the function makes one).
      p_id: input.id as string,
      p_name: input.name,
      p_kind: input.kind,
      p_segment: input.segment,
      p_channel: input.channel ?? undefined,
    }),
  );
}

export async function archiveCostCategory(
  supabase: TypedSupabaseClient,
  id: string,
  archived: boolean,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("su_archive_cost_category", {
      p_id: id,
      p_archived: archived,
    }),
  ) as Result<null>;
}

export async function saveCostEntry(
  supabase: TypedSupabaseClient,
  input: {
    id: string | null;
    categoryId: string;
    startsOn: string;
    endsOn: string;
    amountKes: number;
    utmCampaign: string | null;
    note: string | null;
  },
): Promise<Result<string | null>> {
  return toResult(
    await supabase.rpc("su_save_cost_entry", {
      // A new entry has no id yet (the function makes one).
      p_id: input.id as string,
      p_category_id: input.categoryId,
      p_starts_on: input.startsOn,
      p_ends_on: input.endsOn,
      p_amount_kes: input.amountKes,
      p_utm_campaign: input.utmCampaign ?? undefined,
      p_note: input.note ?? undefined,
    }),
  );
}

export async function deleteCostEntry(
  supabase: TypedSupabaseClient,
  id: string,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("su_delete_cost_entry", { p_id: id }),
  ) as Result<null>;
}

export async function saveEconomicsTarget(
  supabase: TypedSupabaseClient,
  input: {
    segment: Segment;
    metric: string;
    target: number;
    floor: number;
    low: number | null;
  },
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("su_save_economics_target", {
      p_segment: input.segment,
      p_metric: input.metric,
      p_target: input.target,
      p_floor: input.floor,
      p_low: input.low ?? undefined,
    }),
  ) as Result<null>;
}
