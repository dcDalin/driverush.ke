/**
 * The Model Town Board course's lessons (owner, 2026-12-04: lessons teach,
 * drives practise): each `lesson` level of `lib/board/curriculum.ts`, by its
 * id, and its MDX file in this folder. The title, number and place in the
 * course are the level's; a lesson's words and blocks are its file.
 *
 * Lesson ids are what progress is saved under: never change one once
 * shipped. `board-lessons.test.ts` holds this list and the curriculum to
 * each other.
 */
export const BOARD_LESSON_FILES: Readonly<Record<string, string>> = {
  "board-roads": "01-know-the-board/01-roads-and-lines.mdx",
  "lanes-and-angles-board": "02-lanes/01-lanes-and-angles.mdx",
  "roundabout-ways": "03-roundabout/01-straight-and-left.mdx",
};

/** The page a board lesson plays on. */
export const boardLessonPath = (id: string) => `/model-town-board/learn/${id}`;
