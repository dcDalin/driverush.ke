/**
 * The gap task in the junction scene (lesson 1.1): a strip of traffic loops
 * along the near lane, coming from your right, and the learner presses Go.
 * The picture is a CSS animation of the strip; this is the same strip as
 * numbers, so the press is judged on where the traffic really was.
 */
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
/** Where the strip starts, just off the right edge of the 360 px scene. */
export const ENTRY_X = 360;
/**
 * A vehicle between these, coming left, is too close to pull out: from the
 * side road's left edge to about two and a half seconds away, which takes in
 * traffic still just off the right of the picture.
 */
export const DANGER = { from: 112, to: 420 } as const;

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
