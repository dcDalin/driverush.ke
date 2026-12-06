/**
 * What a block knows about the lesson it is in, and how it talks back. The
 * player (`lesson-player.tsx`) provides the lesson; `LessonBlock` (which the
 * MDX build wraps around every block) provides the block. A block, templated
 * or custom, uses one hook: `useBlock()`.
 */
import * as React from "react";

import type { BlockInfo } from "~/lib/lesson/block-types";
import type { BlockResult, SavedLesson } from "~/lib/lesson/theory-store";

/** What the strip under the active block shows. */
export type Footer = {
  tone: "neutral" | "right" | "wrong";
  title?: string;
  message?: React.ReactNode;
  /** The explanation behind "Why?". */
  why?: React.ReactNode;
  primary?: { label: string; onClick: () => void; disabled?: boolean };
  secondary?: { label: string; onClick: () => void };
};

export type LessonRuntime = {
  blocks: readonly BlockInfo[];
  active: number;
  saved: SavedLesson | undefined;
  /** Every block open and the answers marked: the authoring preview. */
  preview: boolean;
  /**
   * A road test: one go at each question (no Try again, no Why? and no
   * Show me until the end), as an exam is.
   */
  test?: boolean;
  /** Revising a finished lesson: every block done and open to look at. */
  revise?: boolean;
  sound: boolean;
  setFooter: (blockId: string, footer: Footer | null) => void;
  complete: (blockId: string, result: BlockResult, feedback?: Footer) => void;
  saveState: (blockId: string, state: unknown) => void;
};

export const LessonContext = React.createContext<LessonRuntime | null>(null);

/**
 * What the strip under a block shows (`block-actions.tsx`): the active
 * block's buttons and feedback, and how the blocks answered in this run
 * went. Apart from the lesson's own context, so a change of button does not
 * render every block again.
 */
export type BlockActionsState = {
  activeId: string;
  shown: Footer | null;
  feedbacks: Readonly<Record<string, Footer>>;
  /** The active block is the last: its Continue is Finish. */
  last: boolean;
  /** Scored answers right first time in a row, the last one included. */
  streak: number;
  /** Open the sheet; `from` (the button) gets the keyboard back on close. */
  openWhy: (why: React.ReactNode, from?: HTMLElement | null) => void;
  /**
   * One step on screen at a time (Brilliant's way): the step shown, and
   * the way back to finished steps and on again. `viewing` is a finished
   * step looked at again; the live step is the cursor.
   */
  step: {
    index: number;
    total: number;
    viewing: boolean;
    /** Revising a finished lesson (`RunnerOptions.revise`). */
    revise?: boolean;
    paged: boolean;
    back: () => void;
    forward: () => void;
  };
};

export const ActionsContext = React.createContext<BlockActionsState | null>(
  null,
);

/**
 * In a review session, the lesson a body belongs to: its blocks are found as
 * `lesson/block`, since block ids are unique only within a lesson.
 */
export const LessonScopeContext = React.createContext<string | null>(null);

export type BlockStatus = "active" | "done" | "ahead";

type BlockScope = { id: string; index: number; status: BlockStatus };

export const BlockContext = React.createContext<BlockScope | null>(null);

/**
 * True for a finished block that is out of sight (another step is on
 * screen): its 3D scene lets its canvas go and shows its still
 * (`WorldCanvas`), so a lesson of many scenes never holds a drawing surface
 * for each. Shown again, the scene is set up afresh.
 */
export const SceneParkedContext = React.createContext(false);

export function useLesson(): LessonRuntime {
  const lesson = React.use(LessonContext);
  if (!lesson) throw new Error("A lesson block must sit inside a lesson");
  return lesson;
}

/**
 * The block's side of the lesson: its status, what was saved for it, and the
 * three calls a block makes. `complete` is once, with a score from 0 to 100;
 * `setFooter` drives the bar at the bottom while the block is active;
 * `save` keeps the block's state so a reload or a scroll back shows it.
 */
export function useBlock() {
  const lesson = useLesson();
  const scope = React.use(BlockContext);
  if (!scope) throw new Error("A block must sit inside <LessonBlock>");
  const { id, status } = scope;
  // The player keeps these three stable, so a block's effects only run when
  // what they show changes.
  const { complete, setFooter, saveState } = lesson;
  const info = lesson.blocks[scope.index];
  // A saved answer counts only for the block as it is now: a question
  // rewritten since is asked again (the runner says so too, and a block
  // that showed its old answer with no Continue left the learner stuck).
  const kept = lesson.saved?.blocks[id];
  // The same test as the runner's `activeAnswered`.
  const done = kept && kept.hash === info?.hash ? kept : undefined;
  return {
    id,
    status,
    active: status === "active",
    /** Answered, or the lesson is a preview: the block shows its final state. */
    settled: status === "done" || (lesson.preview && status !== "active"),
    preview: lesson.preview,
    /** Revising a finished lesson: the block is to look at, play and tap. */
    revise: lesson.revise ?? false,
    test: lesson.test ?? false,
    sound: lesson.sound,
    scored: info?.scored ?? false,
    result: done,
    savedState: done?.state ?? lesson.saved?.drafts?.[id],
    complete: React.useCallback(
      (result: BlockResult, feedback?: Footer) =>
        complete(id, result, feedback),
      [complete, id],
    ),
    setFooter: React.useCallback(
      (footer: Footer | null) => setFooter(id, footer),
      [setFooter, id],
    ),
    save: React.useCallback(
      (state: unknown) => saveState(id, state),
      [saveState, id],
    ),
  };
}

export type BlockApi = ReturnType<typeof useBlock>;
