/**
 * The learner and their schools (owner, 2026-11-30: a learner joins a school
 * by paying its pass): the schools waiting for them (found by their
 * confirmed email: an invite carries no account until they pay), the schools
 * they are enrolled with, and the answers (no thanks, leave, rejoin).
 */
import { orThrow, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

export type SchoolInvite = {
  id: string;
  school: string;
  branch: string;
  /** The invite's last day (owner, 2026-12-01: INVITE_DAYS after it was sent). */
  expiresAt: string;
};
export type Enrolment = {
  id: string;
  schoolId: string;
  school: string;
  branch: string;
};

export async function listMySchoolInvites(
  supabase: TypedSupabaseClient,
): Promise<SchoolInvite[]> {
  const rows = orThrow(await supabase.rpc("my_school_invites"));
  return rows.map((row) => ({
    id: row.link_id,
    school: row.school_name,
    branch: row.branch_name ?? "",
    expiresAt: row.expires_at,
  }));
}

/** The schools the learner is enrolled with now (they paid each one). */
export async function listMyEnrolments(
  supabase: TypedSupabaseClient,
  userId: string,
): Promise<Enrolment[]> {
  const rows = orThrow(
    await supabase
      .from("school_student_links")
      .select("id, school_id, schools(name), school_branches(name)")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("starts_at"),
  );
  return rows.map((row) => ({
    id: row.id,
    schoolId: row.school_id,
    school: row.schools?.name ?? "Your school",
    branch: row.school_branches?.name ?? "",
  }));
}

/**
 * Rejoins a school whose pass still runs on the learner's track for it (it
 * released them, or they left, and it invited them again). Anyone else pays
 * at `/pass` (`payment_required`).
 */
export async function acceptSchoolInvite(
  supabase: TypedSupabaseClient,
  linkId: string,
) {
  return toResult(
    await supabase.rpc("learner_accept_school_link", { p_link_id: linkId }),
  );
}

/** "No thanks": kept private to the learner; the school sees it as unanswered. */
export async function declineSchoolInvite(
  supabase: TypedSupabaseClient,
  linkId: string,
) {
  return toResult(
    await supabase.rpc("learner_decline_school_link", { p_link_id: linkId }),
  );
}

/** Leaves a school now; the pass and its progress go on until the pass ends. */
export async function leaveSchool(
  supabase: TypedSupabaseClient,
  linkId: string,
) {
  return toResult(
    await supabase.rpc("learner_leave_school", { p_link_id: linkId }),
  );
}
