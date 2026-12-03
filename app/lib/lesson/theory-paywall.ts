/**
 * Which theory lessons need a pass (owner, 2026-12-01): chapters 1 to 3 are
 * free (reading the road, signs, the board's theory), and so is the first
 * lesson of every other chapter, as a taste. Everything else needs full
 * access (`hasFullAccess`), the same pass that opens the board.
 *
 * On wherever accounts are (owner, 2026-12-03: no launch switch). Theory
 * lives on the learner's own track, so a school pass that ended does not make it
 * read-only (unlike the board, `trackEnded`).
 */
import * as React from "react";

import type { TheoryChapter, TheoryLesson } from "~/content/theory/course";
import { hasFullAccess, useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { paywallOn } from "~/lib/board/use-paywall";
import type { Stop } from "~/lib/lesson/course-progress";

/** The chapters anyone can play in full without a pass. */
export const FREE_CHAPTERS = 3;

export function lessonFree(
  chapter: Pick<TheoryChapter, "n" | "lessons">,
  lesson: Pick<TheoryLesson, "id">,
): boolean {
  return chapter.n <= FREE_CHAPTERS || chapter.lessons[0]?.id === lesson.id;
}

/** A chapter's road test is free with the chapter (chapters 1 to 3). */
export function roadTestFree(chapter: Pick<TheoryChapter, "n">): boolean {
  return chapter.n <= FREE_CHAPTERS;
}

/** Free without a pass, for a stop on the course (a lesson or a road test). */
export function stopFree(stop: Stop): boolean {
  return stop.kind === "lesson"
    ? lessonFree(stop.chapter, stop.lesson)
    : roadTestFree(stop.chapter);
}

export function lessonPaywalled(
  free: boolean,
  entitlement: Parameters<typeof hasFullAccess>[0],
): boolean {
  return !free && !hasFullAccess(entitlement);
}

/** Whether this lesson is walled for the learner now (false until known). */
export function useLessonWall(free: boolean): boolean {
  const session = useSession();
  const entitlement = useEntitlement();
  const on = paywallOn() && session.status !== "off";
  const known =
    session.status === "signed-out" ||
    (session.status === "signed-in" && entitlement !== null);
  return React.useMemo(
    () => on && known && lessonPaywalled(free, entitlement),
    [on, known, free, entitlement],
  );
}
