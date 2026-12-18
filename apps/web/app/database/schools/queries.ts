/**
 * Reads for a school's dashboard. Each runs as the signed-in person, so row
 * level security decides the rows: an owner sees the whole school, a branch
 * admin the whole school (every branch), staff everything. Reads throw.
 */
import { currentCutoff } from "~/lib/school/student-filters";

import { readAllPages } from "../pages";
import { orThrow } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

/**
 * The schools the caller runs (owner or admin), for the school switcher, the
 * account menu and `/school` (`my_schools()`: one query, the caller's own
 * rows; a school still being set up is not listed).
 */
export async function listMySchools(supabase: TypedSupabaseClient) {
  const rows = orThrow(await supabase.rpc("my_schools"));
  return rows.map((r) => ({
    id: r.school_id,
    name: r.name,
    slug: r.slug,
    status: r.status,
    role: r.role,
    logoPath: (r.logo_path as string | null) ?? null,
    branchIds: r.branch_ids,
    unread: r.unread,
    notifyScope: r.notify_scope,
  }));
}
export type MySchool = Awaited<ReturnType<typeof listMySchools>>[number];

/** Owner and admin invites waiting for the caller's yes or no. */
export async function listMyMemberInvites(supabase: TypedSupabaseClient) {
  const rows = orThrow(await supabase.rpc("my_member_invites"));
  return rows.map((r) => ({
    id: r.invite_id,
    schoolId: r.school_id,
    schoolName: r.school_name,
    logoPath: (r.logo_path as string | null) ?? null,
    role: r.role,
    branchNames: r.branch_names,
    invitedBy: (r.invited_by_name as string | null) ?? null,
    expiresAt: r.expires_at,
  }));
}
export type MyMemberInvite = Awaited<
  ReturnType<typeof listMyMemberInvites>
>[number];

/** The caller's role in a school (owner or admin), or null. */
export async function getMySchoolRole(
  supabase: TypedSupabaseClient,
  schoolId: string,
  userId: string,
) {
  const row = orThrow(
    await supabase
      .from("school_members")
      .select("role")
      .eq("school_id", schoolId)
      .eq("user_id", userId)
      .maybeSingle(),
  );
  return row?.role ?? null;
}

/** The active schools by name (staff read every one): a filter's choices. */
export async function listActiveSchools(
  supabase: TypedSupabaseClient,
): Promise<{ id: string; name: string }[]> {
  return orThrow(
    await supabase
      .from("schools")
      .select("id, name")
      .eq("status", "active")
      .order("name"),
  );
}

export async function getSchool(
  supabase: TypedSupabaseClient,
  schoolId: string,
) {
  return orThrow(
    await supabase
      .from("schools")
      .select("id, name, status, slug")
      .eq("id", schoolId)
      .maybeSingle(),
  );
}

export async function listBranches(
  supabase: TypedSupabaseClient,
  schoolId: string,
) {
  return orThrow(
    await supabase
      .from("school_branches")
      .select(
        "id, name, town, is_active, address, lat, lng, phone, hours, created_at",
      )
      .eq("school_id", schoolId)
      .order("name"),
  );
}

export type SchoolMember = FunctionReturns<"school_members_list">[number];

export async function listSchoolMembers(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<SchoolMember[]> {
  return orThrow(
    await supabase.rpc("school_members_list", { p_school_id: schoolId }),
  );
}

export async function listPendingMemberInvites(
  supabase: TypedSupabaseClient,
  schoolId: string,
) {
  return orThrow(
    await supabase
      .from("school_member_invites")
      .select(
        "id, email, role, branch_ids, created_at, expires_at, sent_count, last_sent_at",
      )
      .eq("school_id", schoolId)
      .eq("status", "pending")
      .order("created_at"),
  );
}

/**
 * The admin and owner invites someone said no to in the last 30 days
 * (owner, 2026-11-30): the Team page shows them as "Declined" so the owner
 * knows the answer. Owner and staff read them.
 */
export async function listDeclinedMemberInvites(
  supabase: TypedSupabaseClient,
  schoolId: string,
  now = Date.now(),
) {
  return orThrow(
    await supabase
      .from("school_member_invites")
      .select("id, email, role, branch_ids, closed_at")
      .eq("school_id", schoolId)
      .eq("status", "declined")
      .gt("closed_at", new Date(now - 30 * 864e5).toISOString())
      .order("closed_at", { ascending: false }),
  );
}

/** One pending admin or owner invite (owner and staff read them). */
export async function getMemberInvite(
  supabase: TypedSupabaseClient,
  inviteId: string,
) {
  return orThrow(
    await supabase
      .from("school_member_invites")
      .select("id, school_id, email, role, branch_ids, status")
      .eq("id", inviteId)
      .maybeSingle(),
  );
}

/** One student link, if the caller's branches include it. */
export async function getStudentLink(
  supabase: TypedSupabaseClient,
  linkId: string,
) {
  return orThrow(
    await supabase
      .from("school_student_links")
      .select("id, school_id, email, status, branch_id, school_branches(name)")
      .eq("id", linkId)
      .maybeSingle(),
  );
}

/** Links not yet over: waiting (pending) or running (active). */
/**
 * A school's current students (`linkIsCurrent`, the database's
 * `private.link_is_current`): waiting invites and enrolments, until a month
 * after they lapsed or their pass ended. Two index ranges
 * (`school_student_links_current_*_idx`), so past students cost nothing;
 * the roster reads them a page at a time when asked.
 */
export async function listCurrentStudentLinks(
  supabase: TypedSupabaseClient,
  schoolId: string,
  now = Date.now(),
) {
  const cutoff = currentCutoff(now);
  return readAllPages((from, to) =>
    supabase
      .from("school_student_links")
      .select(
        "id, email, status, branch_id, starts_at, added_at, expires_at, sent_count, last_sent_at, pass_ends_at, source, school_enrolled_at, branch_choice",
      )
      .eq("school_id", schoolId)
      .or(
        `and(status.eq.pending,expires_at.gt."${cutoff}"),and(status.eq.active,pass_ends_at.gt."${cutoff}")`,
      )
      .order("added_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

export type StudentProgressRow =
  FunctionReturns<"school_student_progress">[number];

export async function listStudentProgress(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<StudentProgressRow[]> {
  return readAllPages((from, to) =>
    supabase
      .rpc("school_student_progress", { p_school_id: schoolId })
      .range(from, to),
  );
}

/** The school's profile (owner, admins and staff read it), or null before its first edit. */
export async function getSchoolProfile(
  supabase: TypedSupabaseClient,
  schoolId: string,
) {
  return orThrow(
    await supabase
      .from("school_profiles")
      .select(
        "tagline, about, phone, whatsapp, email, website_url, socials, brand_paint, brand_ink, logo, logo_mono, updated_at",
      )
      .eq("school_id", schoolId)
      .maybeSingle(),
  );
}
