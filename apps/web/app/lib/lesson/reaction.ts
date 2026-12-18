/**
 * How the timing tasks forgive a learner's reaction time. A learner presses
 * for what they have just seen: a moment that was right a quarter of a
 * second ago (and then changed under their thumb) counts as right. Every
 * timing task (`junction-gap.ts`, `overtake.ts`, `dead-lights.ts`) judges a
 * press this way, at the time of the picture being drawn.
 */
export const REACTION = 0.25;

/** The moment a press is judged at: now, or just before if that was good. */
export function judgedAt(
  seconds: number,
  good: (at: number) => boolean,
): { at: number; good: boolean } {
  if (good(seconds)) return { at: seconds, good: true };
  const before = Math.max(0, seconds - REACTION);
  if (good(before)) return { at: before, good: true };
  return { at: seconds, good: false };
}
