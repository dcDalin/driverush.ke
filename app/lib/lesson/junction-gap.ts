/**
 * The gap task in the junction scene (lesson 1.1): a strip of traffic loops
 * along the near lane, coming from your right, and the learner presses Go.
 * The picture is a CSS animation of the strip; this is the same strip as
 * numbers, so the press is judged on where the traffic really was.
 */
import { judgedAt } from "./reaction";

export const CONVOY = [
  { at: 0, kind: "car" },
  { at: 90, kind: "matatu" },
  { at: 175, kind: "car" },
  { at: 620, kind: "boda" },
  { at: 690, kind: "matatu" },
] as const;

/** The strip's length (px); it loops, so one copy follows another. */
export const STRIP = 900;
/** px a second */
export const SPEED = 110;
export const PERIOD = STRIP / SPEED;
/**
 * Where the strip starts: the first car already on the road in the picture,
 * so the learner sees traffic coming from the first moment (nothing that
 * counts is ever out of sight).
 */
export const ENTRY_X = 300;
/**
 * A vehicle between these, coming left, is too close to pull out: from the
 * side road's left edge to two seconds away (110 units a second). All of it
 * is inside the picture, so a learner is judged only on what they can see.
 */
export const DANGER = { from: 112, to: 335 } as const;

export function convoyXs(seconds: number): number[] {
  const moved = (seconds % PERIOD) * SPEED;
  return CONVOY.flatMap((v) => [
    ENTRY_X + v.at - moved,
    ENTRY_X + v.at + STRIP - moved,
  ]);
}

export function gapIsSafe(seconds: number): boolean {
  return !convoyXs(seconds).some((x) => x > DANGER.from && x < DANGER.to);
}

/** Where the side road meets the near lane (your car's middle). */
const MOUTH_X = 151;

/**
 * After a press at `seconds` that was too soon: how long after it the
 * nearest vehicle goes past the side road's mouth, where the car that
 * pulled out stops (the near miss). Never before the car gets there.
 */
export function closestPass(seconds: number): number {
  const passes = convoyXs(seconds)
    .filter((x) => x > DANGER.from && x < DANGER.to + SPEED)
    .map((x) => (x - MOUTH_X) / SPEED);
  const first = passes.length ? Math.min(...passes) : 0;
  return Math.min(2.4, Math.max(0.8, first));
}

/**
 * A press of Go at `seconds` into the strip's own animation: safe now, or
 * a reaction time ago (`reaction.ts`).
 */
export function judgeGo(seconds: number) {
  return judgedAt(seconds, gapIsSafe);
}
