/**
 * What the lesson player needs from the course a lesson belongs to. The
 * player (`lesson-player.tsx`) and the engine under it know nothing of any
 * one course; each course hands it one of these: where its progress is kept,
 * what its moments send, and where the learner goes next.
 *
 * - Theory (`theory-lessons.ts`): the own track, Review and Mistakes.
 * - The Model Town Board (`board/board-lessons.ts`, owner 2026-12-04): its
 *   lessons teach and its drives practise, kept per track like the board.
 */
import type { BlockInfo } from "./block-types";
import type { DrillLink } from "./theory-drills";
import type { BlockResult, LessonStore, SkillBoxes } from "./theory-store";

export type LessonStart = "lesson" | "again" | "redo";

export type LessonCourse = {
  id: "theory" | "board";
  /** Where the lesson's records and attempts are kept. */
  store: LessonStore;
  /** Time in the lesson counts as practice on this surface. */
  surface: "theory" | "board";
  /** A new attempt was opened. */
  started: (lessonId: string, from: LessonStart, attempt?: string) => void;
  /** A block was answered in the attempt. */
  answered: (
    lessonId: string,
    block: Pick<BlockInfo, "id" | "hash" | "skills">,
    result: BlockResult,
    seconds: number,
    skills: SkillBoxes,
    attempt?: string,
  ) => void;
  /** The lesson was finished. */
  finished: (
    lessonId: string,
    run: { attempt?: string; score: number; stars: number; seconds: number },
  ) => void;
  /** A finished lesson was opened to revise. */
  revised: (lessonId: string) => void;
  /**
   * What the end card offers next, read when the card shows (this lesson is
   * done by then). Null: the route's own `next`.
   */
  upNext: (lessonId: string) => { title: string; href: string } | null;
  /**
   * Practice outside the course for what the lesson taught, offered on its
   * end card: theory's signs lessons lead to the sign trainer.
   */
  drill?: (lessonId: string) => DrillLink | null;
  /** Questions still to fix, in all and in this lesson, and where to fix them. */
  mistakes?: (lessonId: string) => { all: number; here: number; href: string };
  /** The back button's words on the cover and the end card. */
  backLabel: string;
};
