/**
 * The school dashboard's student filters, kept apart from the panel so they
 * can be tested: the statuses offered and which students match.
 */
import type { StudentRow } from "~/database/schools/dashboard";

export const ALL = "all";

export const STUDENTS_PAGE_SIZE = 25;

export const STUDENT_STATUSES = [
  { value: ALL, label: "Everyone" },
  { value: "active", label: "Paid now" },
  { value: "ended", label: "Pass ended" },
  { value: "pending", label: "Waiting to join" },
  { value: "expired", label: "Invite expired" },
] as const;

/**
 * How long after its end a student still counts as current: the database's
 * `private.past_after()` (supabase/schemas/students/functions/current_students.sql).
 */
export const PAST_AFTER_DAYS = 30;

/** The moment before which an end makes a student past. */
export function currentCutoff(now = Date.now()): string {
  return new Date(now - PAST_AFTER_DAYS * 864e5).toISOString();
}

/**
 * `private.link_is_current`: a waiting invite until 30 days after it lapsed,
 * an enrolment until 30 days after its pass ended (the database always sets
 * that end: the day they joined once every pass was refunded).
 * The dashboard reads only these; the rest are "Past students".
 */
export function linkIsCurrent(
  link: {
    status: string;
    expiresAt: string;
    passEndsAt: string | null;
  },
  now = Date.now(),
): boolean {
  const cutoff = now - PAST_AFTER_DAYS * 864e5;
  if (link.status === "pending") return Date.parse(link.expiresAt) > cutoff;
  if (link.status === "active")
    return link.passEndsAt !== null && Date.parse(link.passEndsAt) > cutoff;
  return false;
}

/** Most times an invite may be sent (the database holds the same limit). */
export const MAX_SENDS = 5;

/** Which students match the search and filters (pure, for tests). */
export function filterStudents(
  students: StudentRow[],
  { q, branch, status }: { q: string; branch: string; status: string },
) {
  const needle = q.trim().toLowerCase();
  return students.filter((s) => {
    if (branch !== ALL && s.branchId !== branch) return false;
    if (status === "active" && s.status !== "active") return false;
    if (status === "pending" && (s.status !== "pending" || s.inviteExpired))
      return false;
    if (status === "expired" && !s.inviteExpired) return false;
    if (status === "ended" && s.status !== "ended") return false;
    if (!needle) return true;
    return (
      s.email.toLowerCase().includes(needle) ||
      (s.name ?? "").toLowerCase().includes(needle)
    );
  });
}
