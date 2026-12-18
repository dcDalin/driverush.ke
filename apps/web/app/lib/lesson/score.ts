/**
 * How a block and a lesson are scored, Gonasi's way: every block reports 0
 * to 100, a first-time right answer is 100, each miss costs a share, and
 * showing the answer scores 0. Reading and exploring blocks are not scored.
 */
import { type BlockInfo, isSelfRated } from "./block-types";

type Saved = Readonly<Record<string, { score: number } | undefined>>;

/**
 * A pick-one question with `options` choices: each wrong pick costs an equal
 * share, so 4 options score 100, 75, 50, 25.
 */
export function pickScore(options: number, misses: number): number {
  if (options < 2) return misses === 0 ? 100 : 0;
  return Math.max(0, Math.round(100 - (100 / options) * misses));
}

/** True or false: 100 first time, 50 second, then 0. */
export function trueFalseScore(misses: number): number {
  return misses === 0 ? 100 : misses === 1 ? 50 : 0;
}

/** Sorting or ordering `items` things: each mistake costs one item's share. */
export function itemsScore(items: number, mistakes: number): number {
  if (items <= 0) return 100;
  return Math.max(0, Math.round(100 - (100 / items) * mistakes));
}

/**
 * A typed answer (`<TypeIn>`): 100 first time, 25 off for each miss, never
 * below 0.
 */
export function typeInScore(misses: number): number {
  return Math.max(0, 100 - 25 * misses);
}

/**
 * A guess on a scale (`<Estimate>`): 100 within `tolerance` of the answer,
 * then falling in a straight line to 0 at three times the tolerance.
 */
export function estimateScore(
  guess: number,
  answer: number,
  tolerance: number,
): number {
  const off = Math.abs(guess - answer);
  if (tolerance <= 0) return off === 0 ? 100 : 0;
  if (off <= tolerance) return 100;
  if (off >= 3 * tolerance) return 0;
  return Math.round((100 * (3 * tolerance - off)) / (2 * tolerance));
}

/**
 * The lesson's score: its scored blocks' scores, weighted. A self-rated
 * card is left out: an honest "I missed it" never costs a star.
 */
export function lessonScore(
  blocks: readonly BlockInfo[],
  saved: Saved,
): number {
  const scored = blocks.filter((b) => b.scored && !isSelfRated(b.type));
  const total = scored.reduce((sum, b) => sum + b.weight, 0);
  if (total === 0) return 100;
  const earned = scored.reduce(
    (sum, b) => sum + b.weight * (saved[b.id]?.score ?? 0),
    0,
  );
  return Math.round(earned / total);
}

/**
 * Stars for a score out of 100: 3 at 90 and over, 2 at 70, else 1. A
 * lesson and a drive on the board (`board/score.ts`) earn them the same way.
 */
export function starsForScore(score: number): 1 | 2 | 3 {
  return score >= 90 ? 3 : score >= 70 ? 2 : 1;
}

/** Stars for a finished lesson: 3 at 90 and over, 2 at 70, else 1. */
export function lessonStars(
  blocks: readonly BlockInfo[],
  saved: Saved,
): number {
  return starsForScore(lessonScore(blocks, saved));
}
