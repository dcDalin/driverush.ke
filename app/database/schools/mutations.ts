/**
 * A school's changes, each one database function called as the signed-in
 * person (its guard decides: owner, branch admin or staff). Each returns a
 * Result whose error is a sentence for a toast.
 */
import { fail, ok, reasonFor, type Result, toResult } from "../result";
import type { Json, TypedSupabaseClient } from "../types";

type Client = TypedSupabaseClient;

/** Returns the link id. */
export async function addStudent(
  supabase: Client,
  branchId: string,
  email: string,
) {
  return toResult(
    await supabase.rpc("school_add_student", {
      p_branch_id: branchId,
      p_email: email,
    }),
  );
}

export async function releaseStudent(supabase: Client, linkId: string) {
  return toResult(
    await supabase.rpc("school_release_student", { p_link_id: linkId }),
  );
}

/**
 * Takes a learner who joined by themselves on as the school's own student
 * (owner, 2026-12-05): their next pass has no self-enrolment fee.
 */
export async function enrolSelfJoined(supabase: Client, linkId: string) {
  return toResult(
    await supabase.rpc("school_enrol_self_joined", { p_link_id: linkId }),
  );
}

export async function cancelStudentInvite(supabase: Client, linkId: string) {
  return toResult(
    await supabase.rpc("school_cancel_student_invite", { p_link_id: linkId }),
  );
}

export async function moveStudent(
  supabase: Client,
  linkId: string,
  branchId: string,
) {
  return toResult(
    await supabase.rpc("school_move_student_branch", {
      p_link_id: linkId,
      p_branch_id: branchId,
    }),
  );
}

/** `added` when the email has an account, `invited` when it waits for sign-up. */
export async function addAdmin(
  supabase: Client,
  schoolId: string,
  email: string,
  branchIds: string[],
) {
  return toResult(
    await supabase.rpc("school_add_admin", {
      p_school_id: schoolId,
      p_email: email,
      p_branch_ids: branchIds,
    }),
  );
}

export async function setAdminBranches(
  supabase: Client,
  memberId: string,
  branchIds: string[],
) {
  return toResult(
    await supabase.rpc("school_set_admin_branches", {
      p_member_id: memberId,
      p_branch_ids: branchIds,
    }),
  );
}

export async function removeAdmin(supabase: Client, memberId: string) {
  return toResult(
    await supabase.rpc("school_remove_admin", { p_member_id: memberId }),
  );
}

export async function cancelMemberInvite(supabase: Client, inviteId: string) {
  return toResult(
    await supabase.rpc("school_cancel_member_invite", {
      p_invite_id: inviteId,
    }),
  );
}

export async function createBranch(
  supabase: Client,
  schoolId: string,
  name: string,
  town: string,
) {
  return toResult(
    await supabase.rpc("school_create_branch", {
      p_school_id: schoolId,
      p_name: name,
      p_town: town,
    }),
  );
}

export async function updateBranch(
  supabase: Client,
  branch: { id: string; name: string; town: string; isActive: boolean },
) {
  return toResult(
    await supabase.rpc("school_update_branch", {
      p_branch_id: branch.id,
      p_name: branch.name,
      p_town: branch.town,
      p_is_active: branch.isActive,
    }),
  );
}

/** The profile's words, contacts, socials and colours (owner or staff). */
export async function updateProfile(
  supabase: Client,
  schoolId: string,
  profile: {
    tagline: string;
    about: string;
    phone: string;
    whatsapp: string;
    email: string;
    websiteUrl: string;
    socials: Record<string, string>;
    brandPaint: string;
    brandInk: string;
  },
) {
  return toResult(
    await supabase.rpc("school_update_profile", {
      p_school_id: schoolId,
      p_tagline: profile.tagline,
      p_about: profile.about,
      p_phone: profile.phone,
      p_whatsapp: profile.whatsapp,
      p_email: profile.email,
      p_website_url: profile.websiteUrl,
      p_socials: profile.socials,
      p_brand_paint: profile.brandPaint,
      p_brand_ink: profile.brandInk,
    }),
  );
}

/** A branch's address, map pin, phone and opening hours (owner or staff). */
export async function updateBranchDetails(
  supabase: Client,
  branch: {
    id: string;
    address: string;
    lat: number | null;
    lng: number | null;
    phone: string;
    hours: Json;
  },
) {
  return toResult(
    await supabase.rpc("school_update_branch_details", {
      p_branch_id: branch.id,
      p_address: branch.address,
      // No pin: the function takes nulls (generated types say number).
      p_lat: branch.lat as number,
      p_lng: branch.lng as number,
      p_phone: branch.phone,
      p_hours: branch.hours,
    }),
  );
}

/** Sends a waiting student invite again (open another INVITE_DAYS, within the limits). */
export async function resendStudentInvite(supabase: Client, linkId: string) {
  const { data, error } = await supabase.rpc("school_resend_student_invite", {
    p_link_id: linkId,
  });
  if (error) return fail(reasonFor(error));
  const row = data[0];
  return row ? ok(row) : fail(reasonFor({ message: "not_found" }));
}

/** Sends a waiting owner or admin invite again (open another INVITE_DAYS, within the limits). */
export async function resendMemberInvite(supabase: Client, inviteId: string) {
  const { data, error } = await supabase.rpc("school_resend_member_invite", {
    p_invite_id: inviteId,
  });
  if (error) return fail(reasonFor(error));
  const row = data[0];
  return row ? ok(row) : fail(reasonFor({ message: "not_found" }));
}

export type AddedStudent = {
  email: string;
  linkId: string | null;
  /** "invited", "bad_email", or the reason the database gave. */
  outcome: string;
};

/** Many students to one branch: one answer per email (up to 200). */
export async function addStudents(
  supabase: Client,
  branchId: string,
  emails: string[],
): Promise<Result<AddedStudent[]>> {
  const { data, error } = await supabase.rpc("school_add_students", {
    p_branch_id: branchId,
    p_emails: emails,
  });
  if (error) return fail(reasonFor(error));
  return ok(
    data.map((row) => ({
      email: row.email,
      linkId: row.link_id,
      outcome: row.outcome,
    })),
  );
}

/** An admin leaves the school (their own place only). */
export async function leaveSchoolAsAdmin(supabase: Client, schoolId: string) {
  return toResult(
    await supabase.rpc("school_leave_as_admin", { p_school_id: schoolId }),
  );
}

/** The caller says yes to an invite for their own email; returns the school. */
export async function acceptMemberInvite(supabase: Client, inviteId: string) {
  return toResult(
    await supabase.rpc("school_accept_member_invite", {
      p_invite_id: inviteId,
    }),
  );
}

/** The caller says no to an invite for their own email. */
export async function declineMemberInvite(supabase: Client, inviteId: string) {
  return toResult(
    await supabase.rpc("school_decline_member_invite", {
      p_invite_id: inviteId,
    }),
  );
}
