/**
 * The driving theory course: its chapters and lessons, in playing order.
 * A lesson's words and blocks are its MDX file (in this folder, named by
 * `file`); its title and place in the course are here, so the course page
 * lists every lesson without loading any of them.
 *
 * Lesson ids are what progress is saved under: never change one once
 * shipped. The plan for the whole course is in
 * `reports/Theory coursework draft.md`; only written lessons are listed.
 */
export type TheoryLesson = {
  id: string;
  title: string;
  /** The MDX file, relative to this folder. */
  file: string;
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
};

export const THEORY_COURSE = {
  id: "theory",
  title: "Driving theory",
  chapters: [
    {
      id: "reading-the-road",
      n: 1,
      title: "Reading the road",
      handbookUnits: [2, 3, 9],
      lessons: [
        {
          id: "stop-or-give-way",
          title: "Stop or give way?",
          file: "01-reading-the-road/01-stop-or-give-way.mdx",
        },
        {
          id: "red-amber-green",
          title: "Red, amber, green",
          file: "01-reading-the-road/02-red-amber-green.mdx",
        },
        {
          id: "lights-are-dead",
          title: "The lights are dead",
          file: "01-reading-the-road/03-the-lights-are-dead.mdx",
        },
        {
          id: "keep-left-and-lines",
          title: "Keep left, and the lines that say so",
          file: "01-reading-the-road/04-keep-left-and-lines.mdx",
        },
        {
          id: "crossings-and-kerbs",
          title: "Crossings and yellow kerbs",
          file: "01-reading-the-road/05-crossings-and-yellow-kerbs.mdx",
        },
      ],
      roadTestFile: "01-reading-the-road/road-test.mdx",
    },
    {
      id: "speed-and-space",
      n: 6,
      title: "Speed and space",
      handbookUnits: [10, 11],
      lessons: [
        {
          id: "stopping-distance",
          title: "Stopping distance",
          file: "06-speed-and-space/02-stopping-distance.mdx",
        },
        {
          id: "four-second-rule",
          title: "The 4-second rule",
          file: "06-speed-and-space/03-four-second-rule.mdx",
        },
      ],
      roadTestFile: "06-speed-and-space/road-test.mdx",
    },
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
