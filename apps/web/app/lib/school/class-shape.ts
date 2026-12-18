/**
 * The shape "Your class this week" will have, from the dashboard's frame
 * (owner, 2026-12-05: nothing may move when a streamed part lands). The
 * frame already holds every student's status, pass end, last practice and
 * whether they are stuck or ready, so the overview's skeleton draws as many
 * rows as `school_class_overview` will return. What the frame cannot know
 * (how many levels the stuck ones share, how many road rules were broken)
 * is the read's cap when anyone could fill it.
 */
import type { StudentRow } from "~/database/schools/dashboard";
import { PROGRESS_LIMITS } from "~/lib/progress/limits";
import { linkIsCurrent } from "~/lib/school/student-filters";

const DAY = 864e5;

export type ClassShape = {
  /** No current student who paid: the overview says so in a line. */
  empty: boolean;
  enrolled: number;
  stuck: number;
  inactive: number;
  /** "Look at these first": stuck, not practising, a pass ending, ready. */
  alerts: number;
  /** "Where the class is stuck": distinct levels, at most 5. */
  stuckLevels: number;
  /** "Commonest mistakes": at most 6. */
  mistakes: number;
  /** "Branch by branch": the branches with a running pass, A to Z. */
  branchIds: string[];
};

type Student = Pick<
  StudentRow,
  | "status"
  | "expiresAt"
  | "passEndsAt"
  | "lastPractisedAt"
  | "branchId"
  | "summary"
>;

export function classShape(students: Student[], now = Date.now()): ClassShape {
  // Current as the database says (paid, until 30 days after the pass);
  // the dashboard calls an ended pass "ended".
  const current = students.filter(
    (s) =>
      s.status !== "pending" && linkIsCurrent({ ...s, status: "active" }, now),
  );
  const live = current.filter((s) => s.status === "active");
  const today = new Date(now).toISOString().slice(0, 10);
  const stuck = live.filter((s) => s.summary?.stuck).length;
  const inactive = live.filter(
    (s) =>
      !s.lastPractisedAt ||
      Date.parse(s.lastPractisedAt) < now - PROGRESS_LIMITS.inactiveDays * DAY,
  ).length;
  const ending = live.filter(
    (s) => s.passEndsAt !== null && Date.parse(s.passEndsAt) < now + 7 * DAY,
  ).length;
  const ready = live.filter(
    (s) =>
      s.summary?.ready &&
      (s.summary.testDate === null || s.summary.testDate >= today),
  ).length;
  const practised = live.some((s) => (s.summary?.totalSeconds ?? 0) > 0);
  return {
    empty: current.length === 0,
    enrolled: live.length,
    stuck,
    inactive,
    alerts: Math.min(20, stuck + inactive + ending + ready),
    stuckLevels: Math.min(5, stuck),
    mistakes: practised ? 6 : 0,
    branchIds: [...new Set(live.map((s) => s.branchId))],
  };
}
