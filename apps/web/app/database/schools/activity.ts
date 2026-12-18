/**
 * A school's audit trail (owner, 2026-11-30), read through
 * `supabase/schemas/audit/functions/audit.sql`: the Activity page (the owner
 * and staff see everything, an admin what they did) and a student's history
 * on their page (anyone who runs the school). Reads throw.
 */
import { capCount } from "~/lib/list-count";

import { orThrow } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

export const ACTIVITY_PAGE_SIZE = 25;

type ActivityColumns = Omit<
  FunctionReturns<"school_activity">[number],
  "total_count"
>;
/** Columns the database may leave empty (generated types say they never are). */
type MaybeEmpty =
  | "actor_id"
  | "actor_name"
  | "branch_name"
  | "student_link_id"
  | "student_email"
  | "member_name";
export type ActivityRow = Omit<ActivityColumns, MaybeEmpty> & {
  [K in MaybeEmpty]: ActivityColumns[K] | null;
};
export type AuditAction = ActivityRow["action"];

export type ActivityQuery = {
  actorId?: string | null;
  action?: AuditAction | null;
  branchId?: string | null;
  page?: number;
};

/** One page of the school's activity, newest first, and how many in all. */
export async function listSchoolActivity(
  supabase: TypedSupabaseClient,
  schoolId: string,
  {
    actorId = null,
    action = null,
    branchId = null,
    page = 1,
  }: ActivityQuery = {},
) {
  const rows = orThrow(
    await supabase.rpc("school_activity", {
      p_school_id: schoolId,
      ...(actorId ? { p_actor_id: actorId } : {}),
      ...(action ? { p_action: action } : {}),
      ...(branchId ? { p_branch_id: branchId } : {}),
      p_limit: ACTIVITY_PAGE_SIZE,
      p_offset: (page - 1) * ACTIVITY_PAGE_SIZE,
    }),
  );
  const { total, capped } = capCount(Number(rows[0]?.total_count ?? 0));
  return {
    events: rows.map(({ total_count: _, ...row }) => row as ActivityRow),
    total,
    capped,
    pages: Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE)),
  };
}

type HistoryColumns = FunctionReturns<"school_student_history">[number];
export type HistoryRow = Omit<HistoryColumns, "actor_name" | "branch_name"> & {
  actor_name: string | null;
  branch_name: string | null;
};

/** Everything done about one student, newest first (the latest 200). */
export async function getStudentHistory(
  supabase: TypedSupabaseClient,
  schoolId: string,
  linkId: string,
): Promise<HistoryRow[]> {
  return orThrow(
    await supabase.rpc("school_student_history", {
      p_school_id: schoolId,
      p_link_id: linkId,
    }),
  ) as HistoryRow[];
}
