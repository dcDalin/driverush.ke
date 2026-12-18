/**
 * "Am I ready?" for theory, and today's share of the plan, from the theory
 * store: pure, so the course page, home and tests agree.
 *
 * Ready is the share of the course's skills held at a strong review box
 * (`READY_BOX`, answered right again and again over days), the way the sign
 * trainers count a sign as known. It is what schools see as well.
 */
import { dayKey } from "~/lib/practice-streak";

import type { LessonRecord, SkillBoxes } from "./theory-store";

/** A skill this far up the review boxes counts as ready. */
export const READY_BOX = 3;

/** 0 to 100: the share of `all` skills at `READY_BOX` or above. */
export function theoryReadiness(
  skills: SkillBoxes,
  all: readonly string[],
): number {
  if (all.length === 0) return 0;
  const ready = all.filter((id) => (skills[id]?.box ?? 0) >= READY_BOX).length;
  return Math.round((ready / all.length) * 100);
}

/** Lessons first finished on `today` (`YYYY-MM-DD`), for the plan. */
export function lessonsFinishedOn(
  lessons: Record<string, LessonRecord>,
  today: string,
): number {
  return Object.values(lessons).filter(
    (l) => l.doneAt !== undefined && dayKey(l.doneAt) === today,
  ).length;
}
