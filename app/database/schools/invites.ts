/**
 * Every invite a school sent and where it stands (owner, 2026-12-01),
 * through `supabase/schemas/schools/functions/school_invites.sql`: students'
 * invites for anyone who runs the school, the team's too for the owner and
 * staff. Reads throw.
 */
import type { InviteStatus } from "~/lib/school/invites";

import { orThrow } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

export const INVITES_PAGE_SIZE = 25;

type Columns = Omit<FunctionReturns<"school_invites">[number], "total_count">;
/** Columns the database may leave empty (generated types say they never are). */
type MaybeEmpty = "invited_by_name" | "answered_at";
export type InviteRow = Omit<Columns, MaybeEmpty | "status" | "kind"> & {
  [K in MaybeEmpty]: Columns[K] | null;
} & {
  /** student, or the team role invited: admin or owner. */
  kind: "student" | "admin" | "owner";
  status: InviteStatus;
};

export type InviteQuery = {
  status?: string;
  kind?: string;
  search?: string;
  page?: number;
};

/** One page of the school's invites, newest sent first, and how many in all. */
export async function listSchoolInvites(
  supabase: TypedSupabaseClient,
  schoolId: string,
  { status = "all", kind = "all", search = "", page = 1 }: InviteQuery = {},
) {
  const rows = orThrow(
    await supabase.rpc("school_invites", {
      p_school_id: schoolId,
      p_status: status,
      p_kind: kind,
      ...(search ? { p_search: search } : {}),
      p_limit: INVITES_PAGE_SIZE,
      p_offset: (page - 1) * INVITES_PAGE_SIZE,
    }),
  );
  const total = Number(rows[0]?.total_count ?? 0);
  return {
    invites: rows.map(({ total_count: _, ...row }) => row as InviteRow),
    total,
    pages: Math.max(1, Math.ceil(total / INVITES_PAGE_SIZE)),
  };
}

/** How many of the school's invites are in each status. */
export async function schoolInviteCounts(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<Partial<Record<InviteStatus, number>>> {
  const rows = orThrow(
    await supabase.rpc("school_invite_counts", { p_school_id: schoolId }),
  );
  return Object.fromEntries(rows.map((r) => [r.status, r.invites]));
}
