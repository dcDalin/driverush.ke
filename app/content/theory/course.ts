/**
 * The driving theory course: its chapters and lessons, in playing order.
 * A lesson's words and blocks are its MDX file (in this folder, named by
 * `file`); its title and place in the course are here, so the course page
 * lists every lesson without loading any of them.
 *
 * Lesson ids are what progress is saved under: never change one once
 * shipped. The plan for the whole course is in
 * `reports/Theory coursework draft.md`; only written lessons are listed.
 * Each chapter is its folder's `chapter.ts`, listed here in playing order.
 */

import type { SignCategoryId } from "~/lib/image-focus";

import { chapter as readingTheRoad } from "./01-reading-the-road/chapter";
import { chapter as signsAndSignals } from "./02-signs-and-signals/chapter";
import { chapter as modelTownBoard } from "./03-model-town-board/chapter";
import { chapter as whatHappensNext } from "./04-what-happens-next/chapter";
import { chapter as driversSeat } from "./05-drivers-seat/chapter";
import { chapter as talkingToTheRoad } from "./06-talking-to-the-road/chapter";
import { chapter as junctionsAndOvertaking } from "./07-junctions-and-overtaking/chapter";
import { chapter as speedAndSpace } from "./08-speed-and-space/chapter";
import { chapter as youTheDriver } from "./09-you-the-driver/chapter";
import { chapter as badConditions } from "./10-bad-conditions/chapter";
import { chapter as yourCar } from "./11-your-car/chapter";
import { chapter as atACrash } from "./12-at-a-crash/chapter";
import { chapter as licenceAndTest } from "./13-licence-and-test/chapter";

/**
 * Practice outside the course for what a lesson or chapter taught: a round
 * on the Pelican sign trainer, offered on the end card (`drill-card.tsx`).
 * `codes` drills those chart signs at once (a lesson about a few signs),
 * `category` a round of that class; with neither, the trainer opens on
 * its own start card. `sign` (a chart code) is the card's picture. Only a
 * lesson that teaches signs has one: a sign shown in passing needs none.
 */
export type TheoryDrill = {
  title: string;
  text: string;
  sign: string;
  category?: SignCategoryId;
  codes?: readonly string[];
};

export type TheoryLesson = {
  id: string;
  title: string;
  /** The MDX file, relative to this folder. */
  file: string;
  /** The sign trainer round this lesson leads to, on its end card. */
  drill?: TheoryDrill;
};

export type TheoryChapter = {
  id: string;
  /** The chapter's number in the full course plan. */
  n: number;
  title: string;
  /** NTSA Learner Driver Handbook units it covers. */
  handbookUnits: readonly number[];
  lessons: readonly TheoryLesson[];
  /**
   * The road test's own questions (MDX in this folder): asked first in
   * the chapter's road test, then in Review and Mistakes like any other.
   */
  roadTestFile: string;
  /** The practice the road test's result card leads to. */
  drill?: TheoryDrill;
};

export const THEORY_COURSE = {
  id: "theory",
  title: "Driving theory",
  chapters: [
    readingTheRoad,
    signsAndSignals,
    modelTownBoard,
    whatHappensNext,
    driversSeat,
    talkingToTheRoad,
    junctionsAndOvertaking,
    speedAndSpace,
    youTheDriver,
    badConditions,
    yourCar,
    atACrash,
    licenceAndTest,
  ],
} as const satisfies {
  id: string;
  title: string;
  chapters: readonly TheoryChapter[];
};

export type LessonPlace = {
  chapter: TheoryChapter;
  lesson: TheoryLesson;
  /** The lesson after this one in the course, if any. */
  next: { chapter: TheoryChapter; lesson: TheoryLesson } | null;
};

const ORDER = THEORY_COURSE.chapters.flatMap((chapter: TheoryChapter) =>
  chapter.lessons.map((lesson) => ({ chapter, lesson })),
);

export function theoryLessons(): readonly {
  chapter: TheoryChapter;
  lesson: TheoryLesson;
}[] {
  return ORDER;
}

export function findLesson(
  chapterId: string | undefined,
  lessonId: string | undefined,
): LessonPlace | null {
  const at = ORDER.findIndex(
    (p) => p.chapter.id === chapterId && p.lesson.id === lessonId,
  );
  const here = ORDER[at];
  if (!here) return null;
  return { ...here, next: ORDER[at + 1] ?? null };
}

/** A lesson and its chapter, by the lesson's id. */
export function lessonById(
  lessonId: string,
): { chapter: TheoryChapter; lesson: TheoryLesson } | null {
  return ORDER.find((p) => p.lesson.id === lessonId) ?? null;
}

/**
 * Each chapter ends in a road test (its checkpoint): its id in the catalog
 * and progress, and its page. Never change the form of the id.
 */
export const roadTestId = (chapter: { id: string }) =>
  `road-test-${chapter.id}`;
export const roadTestPath = (chapter: { id: string }) =>
  `/theory/${chapter.id}/road-test`;

/** The chapter whose road test has this id. */
export function chapterByRoadTest(levelId: string): TheoryChapter | null {
  return (
    THEORY_COURSE.chapters.find(
      (c: TheoryChapter) => roadTestId(c) === levelId,
    ) ?? null
  );
}

/**
 * The file a question is written in, by the id it is saved under: a
 * lesson's, or a road test's own questions (`roadTestFile`).
 */
export function questionFile(levelId: string): string | null {
  return (
    lessonById(levelId)?.lesson.file ??
    chapterByRoadTest(levelId)?.roadTestFile ??
    null
  );
}

export function chapterById(
  chapterId: string | undefined,
): TheoryChapter | null {
  return (
    THEORY_COURSE.chapters.find((c: TheoryChapter) => c.id === chapterId) ??
    null
  );
}

export const REVIEW_PATH = "/theory/review";
export const MISTAKES_PATH = "/theory/mistakes";

export const lessonPath = (chapter: { id: string }, lesson: { id: string }) =>
  `/theory/${chapter.id}/${lesson.id}`;

export const THEORY_PATH = "/theory";
