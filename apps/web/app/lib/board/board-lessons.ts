/**
 * The Model Town Board course, as the lesson player sees it
 * (`lesson-course.ts`; owner, 2026-12-04): lessons teach, drives practise.
 *
 * - Progress: the `board-lessons` store, once per track like the board.
 * - A lesson level is opened and finished in the board's own store too, so
 *   the level list, Continue and the school's view count it as any level,
 *   on the board's track. The board's store (and the drive engine it brings)
 *   is fetched only for that, never to open a lesson.
 * - Next on the end card: the level after the lesson, most often its drive.
 */
import { analytics } from "~/lib/analytics";
import { levelHref } from "~/lib/board-guides";
import type * as BoardStore from "~/lib/board-store";
import type { LessonCourse } from "~/lib/lesson/lesson-course";

import { useBoardLessonStore } from "./board-lesson-store";
import { levelAfter, levelById } from "./curriculum";

const withBoard = (act: (store: typeof BoardStore) => void) => {
  void import("~/lib/board-store").then(act);
};

export const BOARD_LESSONS: LessonCourse = {
  id: "board",
  store: useBoardLessonStore,
  surface: "board",
  backLabel: "Back to the levels",
  started: (lessonId, from) => {
    withBoard((m) => m.useBoardStore.getState().lessonOpened(lessonId));
    analytics.boardLessonStarted({ lesson: lessonId, from });
  },
  // A board lesson's blocks are kept on the phone and in the saved store;
  // the database's block tables are theory's until the catalog lists the
  // board's blocks.
  answered: () => {},
  finished: (lessonId, run) => {
    withBoard((m) => m.useBoardStore.getState().lessonFinished(lessonId));
    analytics.boardLessonCompleted({
      lesson: lessonId,
      stars: run.stars,
      score: Math.round(run.score),
      seconds: run.seconds,
    });
  },
  revised: (lessonId) => analytics.boardLessonRevised({ lesson: lessonId }),
  upNext: (lessonId) => {
    const level = levelById(lessonId);
    const after = level ? levelAfter(level) : undefined;
    if (!after) return null;
    return {
      title:
        after.kind === "drive"
          ? `Drive it: ${after.title}`
          : `Level ${after.n}: ${after.title}`,
      href: levelHref(after.id),
    };
  },
};
