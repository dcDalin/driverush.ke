/**
 * What DriveRush staff read of learning (owner, 2026-11-30): every learner
 * a page at a time (`admin_list_learners`), one learner in full
 * (`admin_learner_detail`), and the platform's numbers for a period
 * (`admin_learning_metrics`). Staff only; reads throw, an unknown learner
 * is null.
 */
import { capCount } from "~/lib/list-count";

import { orThrow } from "../result";
import type { ProgressFigures, TrackDetail } from "../schools/progress";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

export const LEARNERS_PAGE_SIZE = 25;

type LearnerColumns = Omit<
  FunctionReturns<"admin_list_learners">[number],
  "total_count"
>;
type MaybeEmpty = "full_name" | "last_active_at";
export type LearnerRow = Omit<LearnerColumns, MaybeEmpty> & {
  [K in MaybeEmpty]: LearnerColumns[K] | null;
};

export type LearnerQuery = {
  search?: string;
  school?: string | null;
  scope?: "any" | "school" | "none";
  activity?: "any" | "active" | "inactive" | "never";
  paid?: "any" | "yes" | "no";
  sort?: "recent" | "joined" | "readiness" | "time" | "name";
  page?: number;
};

export async function listLearners(
  supabase: TypedSupabaseClient,
  q: LearnerQuery = {},
) {
  const page = q.page ?? 1;
  const rows = orThrow(
    await supabase.rpc("admin_list_learners", {
      p_search: q.search ?? "",
      ...(q.school ? { p_school: q.school } : {}),
      p_scope: q.scope ?? "any",
      p_activity: q.activity ?? "any",
      p_paid: q.paid ?? "any",
      p_sort: q.sort ?? "recent",
      p_limit: LEARNERS_PAGE_SIZE,
      p_offset: (page - 1) * LEARNERS_PAGE_SIZE,
    }),
  );
  const { total, capped } = capCount(Number(rows[0]?.total_count ?? 0));
  return {
    learners: rows.map(({ total_count: _, ...row }) => row as LearnerRow),
    total,
    capped,
    pages: Math.max(1, Math.ceil(total / LEARNERS_PAGE_SIZE)),
  };
}

export type LearnerTrack = {
  track_id: string;
  school_id: string | null;
  school_name: string | null;
  pass_running: boolean;
  pass_ends_at: string | null;
  joined_at: string | null;
  summary: ProgressFigures;
  detail: TrackDetail;
};

export type LearnerDetail = {
  learner: {
    user_id: string;
    email: string;
    full_name: string | null;
    joined_at: string;
    last_sign_in_at: string | null;
  };
  chosen_track_id: string | null;
  tracks: LearnerTrack[];
  payments: {
    id: string;
    amount_kes: number;
    status: string;
    school_name: string | null;
    created_at: string;
    settled_at: string | null;
  }[];
  /** Free passes they took up (owner, 2026-12-18): a tester's tag. */
  free_passes: {
    invite_id: string;
    months: number;
    note: string;
    sent_at: string;
    accepted_at: string;
  }[];
};

export async function getLearnerDetail(
  supabase: TypedSupabaseClient,
  userId: string,
): Promise<LearnerDetail | null> {
  const { data, error } = await supabase.rpc("admin_learner_detail", {
    p_user_id: userId,
  });
  if (error) {
    if (error.code === "P0002") return null;
    throw error;
  }
  return data as unknown as LearnerDetail;
}

export type LearningMetrics = {
  days: number;
  activity: {
    today: number;
    week: number;
    month: number;
    period: number;
    previous: number;
    minutes_per_active_week: number;
  };
  growth: {
    signups: number;
    previous: number;
    learners: number;
    activated: number;
    activation_base: number;
    paid_30d: number;
    paying_now: number;
    paywall_seen: number;
    paywall_paid_7d: number;
  };
  funnel: {
    level_id: string;
    n: number;
    title: string;
    kind: string;
    learners: number;
  }[];
  outcomes: {
    mocks: number;
    mock_passes: number;
    ntsa_passed: number;
    ntsa_failed: number;
    ready_now: number;
    median_days_to_ready: number | null;
  };
  retention: {
    week: string;
    size: number;
    w1: number;
    w2: number;
    w3: number;
    w4: number;
  }[];
  schools: {
    school_id: string;
    name: string;
    slug: string;
    enrolled: number;
    active_week: number;
    avg_readiness: number;
    ready: number;
    /** Enrolled on their own with the school's code, or invited by it. */
    self_joined: number;
    invited: number;
    passes: number;
    revenue_kes: number;
  }[];
  daily: { day: string; active: number; signups: number; minutes: number }[];
};

export async function getLearningMetrics(
  supabase: TypedSupabaseClient,
  days: number,
): Promise<LearningMetrics> {
  const data = orThrow(
    await supabase.rpc("admin_learning_metrics", { p_days: days }),
  );
  return data as unknown as LearningMetrics;
}
