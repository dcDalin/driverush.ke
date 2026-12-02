/**
 * Where a learner is in the theory course, from their theory store: each
 * stop in the course (a lesson or a chapter's road test) with its state, the
 * next stop (what Continue opens), and whether they have started at all.
 * Pure, so the course page, home and tests all agree.
 */
import {
  lessonPath,
  roadTestPath,
  type TheoryChapter,
  type TheoryLesson,
} from "~/content/theory/course";

import type { LessonRecord, RoadTest, SavedLesson } from "./theory-store";

export type StopState = "done" | "next" | "todo";

export type Stop =
  | {
      kind: "lesson";
      chapter: TheoryChapter;
      lesson: TheoryLesson;
      href: string;
      state: StopState;
      stars: number;
      /** An attempt is in progress (Continue, not Start). */
      inProgress: boolean;
    }
  | {
      kind: "road_test";
      chapter: TheoryChapter;
      href: string;
      state: StopState;
      best: number | null;
    };

export type TheoryProgress = {
  lessons: Record<string, LessonRecord>;
  play: Record<string, SavedLesson>;
  roadTests: Record<string, RoadTest>;
};

/** Every stop in course order, with the first not done marked next. */
export function courseStops(
  chapters: readonly TheoryChapter[],
  progress: TheoryProgress,
): Stop[] {
  const stops: Stop[] = [];
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      const record = progress.lessons[lesson.id];
      const attempt = progress.play[lesson.id];
      const done = Boolean(record?.doneAt);
      stops.push({
        kind: "lesson",
        chapter,
        lesson,
        href: lessonPath(chapter, lesson),
        state: done ? "done" : "todo",
        stars: record?.stars ?? 0,
        inProgress: Boolean(
          attempt &&
          (!record?.lastDoneAt || attempt.startedAt > record.lastDoneAt) &&
          Object.keys(attempt.blocks).length > 0,
        ),
      });
    }
    const test = progress.roadTests[chapter.id];
    stops.push({
      kind: "road_test",
      chapter,
      href: roadTestPath(chapter),
      state: test?.passedAt ? "done" : "todo",
      best: test ? test.best : null,
    });
  }
  // Next is the first stop not done after the one last finished (a lesson
  // finished, a road test taken), so a learner who started further on
  // carries on from there: the course page's Continue, the header and a
  // lesson's "Next" all agree. Nothing after it: the first not
  // done from the start.
  const lastAt = stops.map((s) =>
    s.kind === "lesson"
      ? (progress.lessons[s.lesson.id]?.lastDoneAt ??
        progress.lessons[s.lesson.id]?.doneAt ??
        0)
      : (progress.roadTests[s.chapter.id]?.lastAt ?? 0),
  );
  const latest = Math.max(0, ...lastAt);
  let from = latest > 0 ? lastAt.indexOf(latest) : -1;
  // A road test taken (passed or not) leads back to its own chapter: its
  // lessons not yet done come first, then the test again if it was failed.
  // Only a chapter with everything done hands on to the next.
  const last = stops[from];
  if (last?.kind === "road_test") {
    from = stops.findIndex((s) => s.chapter.id === last.chapter.id) - 1;
  }
  const next =
    stops.find((s, i) => i > from && s.state !== "done") ??
    stops.find((s) => s.state !== "done");
  if (next) next.state = "next";
  return stops;
}

/** The stop Continue opens, or null once every stop is done. */
export function nextStop(stops: readonly Stop[]): Stop | null {
  return stops.find((s) => s.state === "next") ?? null;
}

/** Whether the learner has begun the course (any lesson touched). */
export function theoryStarted(progress: TheoryProgress): boolean {
  return (
    Object.keys(progress.lessons).length > 0 ||
    Object.values(progress.play).some((a) => Object.keys(a.blocks).length > 0)
  );
}

/** Lessons finished, of how many (for a line under the course). */
export function lessonsDone(stops: readonly Stop[]): {
  done: number;
  total: number;
} {
  const lessons = stops.filter((s) => s.kind === "lesson");
  return {
    done: lessons.filter((s) => s.state === "done").length,
    total: lessons.length,
  };
}
