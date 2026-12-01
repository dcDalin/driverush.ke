/**
 * How a lesson answers a touch: a sound and a buzz, landing in the same
 * frame as what is seen. Feedback that arrives at once, in more than one
 * sense, is what makes an answer feel judged by the learner's own action
 * (and is remembered better for it), so nothing here waits on anything.
 *
 * Sound follows the player's switch; the buzz does not, since a phone on
 * silent is exactly when a buzz is wanted.
 */
import * as React from "react";

import { BUZZ, buzz, playSfx, type SfxName, warmSfx } from "~/lib/sounds";

import { LessonContext } from "./lesson-runtime";

export type Feel =
  /** An answer picked, a lamp switched, a place tapped. */
  | "tap"
  | "right"
  | "wrong"
  /** Try again. */
  | "retry"
  /** Show me. */
  | "show"
  /** Continue: the click, then the next block's arrival. */
  | "next"
  /** A card turned over. */
  | "flip"
  /** The lesson finished. */
  | "done";

const SOUND: Record<Feel, SfxName> = {
  tap: "tap",
  right: "correct",
  wrong: "wrong",
  retry: "retry",
  show: "show",
  next: "next",
  flip: "reveal",
  done: "lesson",
};

const HAPTIC: Record<Feel, number | number[]> = {
  tap: BUZZ.tap,
  right: BUZZ.right,
  wrong: BUZZ.miss,
  retry: BUZZ.tap,
  show: BUZZ.tap,
  next: BUZZ.tap,
  flip: BUZZ.tap,
  done: BUZZ.done,
};

/** Everything a lesson can play, for warming. */
const LESSON_SFX: readonly SfxName[] = [
  ...new Set([...Object.values(SOUND), "whoosh" as const]),
];

export function feel(kind: Feel, sound: boolean): void {
  if (sound) playSfx(SOUND[kind]);
  buzz(HAPTIC[kind]);
}

/** Fetch and decode a lesson's sounds ahead, so the first is not late. */
export function warmLessonSounds(): void {
  warmSfx(LESSON_SFX);
}

/** `feel`, with the player's sound switch read from the lesson. */
export function useFeel(): (kind: Feel) => void {
  const sound = React.use(LessonContext)?.sound ?? false;
  return React.useCallback((kind: Feel) => feel(kind, sound), [sound]);
}
