/**
 * The theory course page's outline, Gonasi's way (owner, 2026-12-02): every
 * chapter open under its header, its lessons then its road test. Pure, so
 * the page, home and tests agree.
 */
import type { TheoryChapter } from "~/content/theory/course";

import { type Stop, weightPercent } from "./course-progress";

export type ChapterGroup = {
  chapter: TheoryChapter;
  /** Its lessons, then its road test. */
  stops: Stop[];
  /** Lessons done, of how many. */
  done: number;
  total: number;
  /** Played, by block weight, 0 to 100 (Gonasi's chapter progress). */
  percent: number;
  /** Every lesson is done (the road test is its own moment). */
  complete: boolean;
  /** The stop to play next is in it. */
  current: boolean;
};

export function chapterGroups(
  chapters: readonly TheoryChapter[],
  stops: readonly Stop[],
): ChapterGroup[] {
  return chapters.map((chapter) => {
    const own = stops.filter((s) => s.chapter.id === chapter.id);
    const lessons = own.filter((s) => s.kind === "lesson");
    const done = lessons.filter((s) => s.state === "done").length;
    return {
      chapter,
      stops: own,
      done,
      total: lessons.length,
      percent: weightPercent(own),
      complete: lessons.length > 0 && done === lessons.length,
      current: own.some((s) => s.state === "next"),
    };
  });
}

/**
 * The path's zig-zag: how far each node sits from the middle, as a share
 * of the swing. A fixed wave (Gonasi's is random), so the server and the
 * browser draw the same path.
 */
const WAVE = [0, 0.55, 1, 0.55, 0, -0.55, -1, -0.55] as const;

export function pathOffset(index: number): number {
  return WAVE[((index % WAVE.length) + WAVE.length) % WAVE.length] ?? 0;
}

/** A stop's status in words, for its card and its hover card. */
export function stopStatus(stop: Stop, walled: boolean): string {
  if (stop.kind === "road_test") {
    if (stop.state === "done")
      return `Passed${stop.best !== null ? `, best ${stop.best}%` : ""}`;
    return stop.best !== null ? `Best so far ${stop.best}%` : "Not taken";
  }
  if (walled) return "Needs a pass";
  if (stop.state === "done")
    return stop.stars >= 3 ? "Done, 3 stars" : `Done, ${stop.stars} of 3 stars`;
  if (stop.inProgress) return "In progress";
  if (stop.state === "next") return "Up next";
  return "Not started";
}

/** What a tap on a stop does, in words. */
export function stopAction(stop: Stop): string {
  if (stop.kind === "road_test")
    return stop.state === "done" ? "Take it again" : "Take the road test";
  // Done: revise it, or redo it for more stars (the lesson's cover asks).
  if (stop.state === "done")
    return stop.stars >= 3 ? "Revise" : "Revise or redo";
  return stop.inProgress ? "Continue" : "Start";
}

/** A stop's name: the lesson's title, or "Road test". */
export function stopTitle(stop: Stop): string {
  return stop.kind === "lesson" ? stop.lesson.title : "Road test";
}

/** Where a finished lesson or road test sends the learner back to. */
export function chapterReturn(coursePath: string, chapterId: string): string {
  return `${coursePath}?chapter=${encodeURIComponent(chapterId)}`;
}

const CELEBRATED = "driverush:theory-chapters-celebrated";

/** Whether a finished chapter has had its confetti, on this phone. */
export function chapterCelebrated(id: string): boolean {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(CELEBRATED) ?? "[]");
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}

export function markChapterCelebrated(id: string): void {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(CELEBRATED) ?? "[]");
    const ids = Array.isArray(list) ? list.filter((x) => x !== id) : [];
    localStorage.setItem(CELEBRATED, JSON.stringify([...ids, id]));
  } catch {
    // Storage full or off: the confetti may show again; nothing breaks.
  }
}
