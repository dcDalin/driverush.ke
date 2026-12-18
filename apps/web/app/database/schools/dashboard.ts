/**
 * Everything a school's dashboard shows, in one call for its loader and one
 * round trip to the database: the school, the caller's place in it,
 * branches, team, invites and students (each enrolled one with their
 * figures from the progress tables: the board on this school's own track,
 * signs and the test from their own; and this school's pass; owner,
 * 2026-11-30). Null when the school does not exist or the caller has
 * no place in it.
 */
import { defaultBranchId } from "~/lib/school/branches";

import { isStaffRole } from "../auth/roles";
import type { AppRole, SchoolRole, TypedSupabaseClient } from "../types";
import {
  getSchool,
  listBranches,
  listCurrentStudentLinks,
  listDeclinedMemberInvites,
  listPendingMemberInvites,
  listSchoolMembers,
  listStudentProgress,
} from "./queries";

/** A student's practice in numbers (`school_student_progress`). */
export type ProgressSummary = {
  levels: number;
  levelsTotal: number;
  readiness: number;
  streakDays: number;
  signsMastered: number;
  totalSeconds: number;
  stuck: boolean;
  ready: boolean;
  testDate: string | null;
  testResult: string | null;
};

export type StudentRow = {
  id: string;
  email: string;
  name: string | null;
  branchId: string;
  /**
   * pending: invited, not paid yet. active: paid, this school's pass runs.
   * ended: enrolled, but the pass ended (progress view only).
   */
  status: "pending" | "active" | "ended";
  addedAt: string | null;
  /** A waiting invite past its INVITE_DAYS: send it again to renew it. */
  inviteExpired: boolean;
  /** When the invite closes (or closed); meaningless once they joined. */
  expiresAt: string;
  /** How many times the invite has been sent (at most 5), and when last. */
  sentCount: number;
  lastSentAt: string;
  summary: ProgressSummary | null;
  /** When the learner's pass with this school runs out (past once ended). */
  passEndsAt: string | null;
  /** The last practice that counts for this school (its track, or signs). */
  lastPractisedAt: string | null;
  /**
   * Joined by themselves (owner, 2026-12-05): they paid DriveRush a
   * self-enrolment fee on each pass, until the school enrolled them as its
   * own (`enrolledBySchool`).
   */
  selfJoined: boolean;
  enrolledBySchool: boolean;
  /**
   * A self-joined learner's branch (owner, 2026-12-05): picked on /pass, or
   * assigned (they left it: the school's first). Null once the school moves
   * them, and for everyone the school brought.
   */
  branchChoice: "picked" | "assigned" | null;
};

export type DashboardRole = SchoolRole | "staff";

/** A settled read's answer, or its error raised. */
function valueOf<T>(read: PromiseSettledResult<T>): T {
  if (read.status === "rejected") throw read.reason;
  return read.value;
}

export async function getSchoolDashboard(
  supabase: TypedSupabaseClient,
  {
    schoolId,
    userId,
    role,
  }: { schoolId: string; userId: string; role: AppRole },
  now = Date.now(),
) {
  // One round trip: everything at once. A stranger to the school sees no
  // school (row level security) and is refused the rest, so those errors
  // count only once the school is known to be theirs to see. The pending
  // invites are for the owner and staff only; anyone else's are dropped
  // below.
  const [schoolRead, ...rest] = await Promise.allSettled([
    getSchool(supabase, schoolId),
    listBranches(supabase, schoolId),
    listSchoolMembers(supabase, schoolId),
    listCurrentStudentLinks(supabase, schoolId, now),
    listStudentProgress(supabase, schoolId),
    listPendingMemberInvites(supabase, schoolId).catch(() => []),
    listDeclinedMemberInvites(supabase, schoolId, now).catch(() => []),
  ] as const);
  const school = valueOf(schoolRead);
  if (!school) return null;
  // An active school is public, so a learner sees its row too: who belongs
  // is told by the team, which the database refuses anyone outside it
  // (42501). That refusal means "not a member", never an error page; any
  // other failure still breaks.
  const staff = isStaffRole(role);
  const teamRead = rest[1];
  if (
    teamRead.status === "rejected" &&
    (teamRead.reason as { code?: string } | null)?.code === "42501"
  )
    return null;
  const team = valueOf(teamRead);
  const me = team.find((m) => m.user_id === userId);
  if (!me && !staff) return null;
  const [branches, links, progress, pendingInvites, declined] = [
    valueOf(rest[0]),
    valueOf(rest[2]),
    valueOf(rest[3]),
    valueOf(rest[4]),
    valueOf(rest[5]),
  ];
  const myRole: DashboardRole = me?.role ?? "staff";
  const canManage = myRole === "owner" || staff;
  const invites = (canManage ? pendingInvites : []).map((invite) => ({
    ...invite,
    expired: Date.parse(invite.expires_at) <= now,
  }));

  const byLink = new Map(progress.map((row) => [row.link_id, row]));
  const students: StudentRow[] = links.map((link) => {
    const row = byLink.get(link.id);
    const current = link.status === "active" && row?.pass_running === true;
    return {
      id: link.id,
      email: link.email,
      name: row?.full_name ?? null,
      branchId: link.branch_id,
      status:
        link.status === "pending" ? "pending" : current ? "active" : "ended",
      addedAt: link.added_at,
      inviteExpired:
        link.status === "pending" && Date.parse(link.expires_at) <= now,
      expiresAt: link.expires_at,
      sentCount: link.sent_count,
      lastSentAt: link.last_sent_at,
      summary: row
        ? {
            levels: row.levels_done,
            levelsTotal: row.levels_total,
            readiness: row.readiness,
            streakDays: row.streak_days,
            signsMastered: row.signs_mastered,
            totalSeconds: row.total_seconds,
            stuck: row.stuck,
            ready: row.ready,
            testDate: row.test_date,
            testResult: row.test_result,
          }
        : null,
      passEndsAt: row?.pass_ends_at ?? null,
      lastPractisedAt: row?.last_active_at ?? null,
      selfJoined: link.source === "school_code",
      enrolledBySchool: link.school_enrolled_at !== null,
      branchChoice: link.branch_choice,
    };
  });

  return {
    school,
    role: myRole,
    canManage,
    // Everyone who runs the school works in every branch (owner,
    // 2026-11-30); an admin's assigned branches are only where forms start.
    myBranchIds: branches.map((b) => b.id),
    assignedBranchIds: canManage ? [] : (me?.branch_ids ?? []),
    defaultBranchId: defaultBranchId(
      branches,
      canManage ? [] : (me?.branch_ids ?? []),
    ),
    branches,
    team,
    invites,
    /** Invites said no to in the last 30 days (the owner and staff only). */
    declinedInvites: canManage ? declined : [],
    students,
  };
}

export type SchoolDashboard = NonNullable<
  Awaited<ReturnType<typeof getSchoolDashboard>>
>;
