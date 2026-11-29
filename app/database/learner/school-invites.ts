/**
 * The learner and their schools: the schools waiting for them to say yes
 * (found by their confirmed email: an invite carries no account until they
 * join), their current school, and the answers (join, no thanks, leave).
 * Joining ends any current school's month early (the database does it).
 */
import { orThrow, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

export type SchoolInvite = { id: string; school: string; branch: string };
export type CurrentSchool = {
  id: string;
  school: string;
  branch: string;
  endsAt: string | null;
};

export async function listMySchoolInvites(
  supabase: TypedSupabaseClient,
): Promise<SchoolInvite[]> {
  const rows = orThrow(await supabase.rpc("my_school_invites"));
  return rows.map((row) => ({
    id: row.link_id,
    school: row.school_name,
    branch: row.branch_name ?? "",
  }));
}

/** The learner's school this month (their own active link), or null. */
export async function getMyCurrentSchool(
  supabase: TypedSupabaseClient,
  userId: string,
): Promise<CurrentSchool | null> {
  const row = orThrow(
    await supabase
      .from("school_student_links")
      .select("id, ends_at, schools(name), school_branches(name)")
      .eq("user_id", userId)
      .eq("status", "active")
      .gt("ends_at", new Date().toISOString())
      .maybeSingle(),
  );
  return row
    ? {
        id: row.id,
        school: row.schools?.name ?? "Your school",
        branch: row.school_branches?.name ?? "",
        endsAt: row.ends_at,
      }
    : null;
}

export async function acceptSchoolInvite(
  supabase: TypedSupabaseClient,
  linkId: string,
) {
  return toResult(
    await supabase.rpc("learner_accept_school_link", { p_link_id: linkId }),
  );
}

export async function declineSchoolInvite(
  supabase: TypedSupabaseClient,
  linkId: string,
) {
  return toResult(
    await supabase.rpc("learner_decline_school_link", { p_link_id: linkId }),
  );
}

/** Leaves the current school now; their own paid time goes on as it was. */
export async function leaveSchool(
  supabase: TypedSupabaseClient,
  linkId: string,
) {
  return toResult(
    await supabase.rpc("learner_leave_school", { p_link_id: linkId }),
  );
}
