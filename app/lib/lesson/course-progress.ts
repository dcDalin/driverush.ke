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

import { LESSON_BLOCKS, type LessonBlock } from "./lesson-blocks.gen";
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
      /**
       * How far through the lesson, 0 to 100, Gonasi's way: the weight of
       * its blocks answered on their words as they are now, of its whole
       * weight (`lessonWeight`); 100 once finished.
       */
      percent: number;
      /** That weight: answered, and in all (for a chapter's or the course's share). */
      weightDone: number;
      weightTotal: number;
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

/**
 * A lesson's weight answered and in all: a block counts once it was answered
 * on its words as they are now (its hash), the database's rule too
 * (`private.refresh_theory_progress`). A finished lesson counts whole, even
 * if a block was reworded since.
 */
export function lessonWeight(
  blocks: readonly LessonBlock[] | undefined,
  record: LessonRecord | undefined,
): { done: number; total: number; percent: number } {
  const total = (blocks ?? []).reduce((sum, b) => sum + b.weight, 0);
  if (record?.doneAt) return { done: total, total, percent: 100 };
  const done = (blocks ?? []).reduce(
    (sum, b) => sum + (record?.blocks[b.id]?.hash === b.hash ? b.weight : 0),
    0,
  );
  return {
    done,
    total,
    // Never 100 before the lesson is finished: its end still waits.
    percent: total > 0 ? Math.min(99, Math.floor((done * 100) / total)) : 0,
  };
}

/** Every stop in course order, with the first not done marked next. */
/**
 * A lesson as the database counts it (`/api/me/theory-progress`): taken
 * when it is ahead of the phone (played on another phone, its saved copy
 * not here yet).
 */
export type ServerLesson = {
  weightDone: number;
  done: boolean;
  doneAt: string | null;
};

export function courseStops(
  chapters: readonly TheoryChapter[],
  progress: TheoryProgress,
  /** Each lesson's blocks (the catalog's; tests pass their own). */
  lessonBlocks: Readonly<
    Record<string, readonly LessonBlock[]>
  > = LESSON_BLOCKS,
  /** The database's count, by lesson id, for a signed-in learner. */
  server: Readonly<Record<string, ServerLesson>> = {},
): Stop[] {
  const stops: Stop[] = [];
  for (const chapter of chapters) {
    for (const lesson of chapter.lessons) {
      const remote = server[lesson.id];
      const own = progress.lessons[lesson.id];
      // Finished on another phone: finished here too.
      const record: LessonRecord | undefined =
        remote?.done && !own?.doneAt
          ? {
              blocks: own?.blocks ?? {},
              doneAt: Date.parse(remote.doneAt ?? "") || 1,
              stars: own?.stars,
            }
          : own;
      const attempt = progress.play[lesson.id];
      const done = Boolean(record?.doneAt);
      const weight = withServer(
        lessonWeight(lessonBlocks[lesson.id], record),
        remote,
      );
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
        percent: weight.percent,
        weightDone: weight.done,
        weightTotal: weight.total,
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

/** The higher of the phone's weight answered and the database's. */
function withServer(
  weight: { done: number; total: number; percent: number },
  remote: ServerLesson | undefined,
): { done: number; total: number; percent: number } {
  if (!remote || weight.percent === 100 || remote.weightDone <= weight.done) {
    return weight;
  }
  const done = Math.min(weight.total, remote.weightDone);
  return {
    done,
    total: weight.total,
    percent:
      weight.total > 0
        ? Math.min(99, Math.floor((done * 100) / weight.total))
        : 0,
  };
}

/**
 * The share of a set of stops' lessons played, by block weight, 0 to 100
 * (a chapter's, the course's): 100 only when every lesson is finished.
 */
export function weightPercent(stops: readonly Stop[]): number {
  const lessons = stops.filter((s) => s.kind === "lesson");
  const total = lessons.reduce((sum, s) => sum + s.weightTotal, 0);
  if (lessons.length > 0 && lessons.every((s) => s.state === "done"))
    return 100;
  if (total <= 0) return 0;
  const done = lessons.reduce((sum, s) => sum + s.weightDone, 0);
  return Math.min(99, Math.floor((done * 100) / total));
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
