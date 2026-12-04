/**
 * Places on a scene's flat, for a block that asks where you would put your
 * car (`drag-car.tsx`): which one a spot is in, and a place's middle. Pure.
 */

/** A place on the flat (scene units): a box. */
export type Place = { x: number; y: number; w: number; h: number };

/**
 * Which place a car standing at `at` (scene units) is in: the one whose box
 * holds it, or, within `slack` units of a box, the nearest. -1 for none.
 */
export function placeAt(
  places: readonly (Place | undefined)[],
  at: { x: number; y: number },
  slack = 0,
): number {
  let best = -1;
  let bestOut = Infinity;
  places.forEach((p, i) => {
    if (!p) return;
    const dx = Math.max(p.x - at.x, 0, at.x - (p.x + p.w));
    const dy = Math.max(p.y - at.y, 0, at.y - (p.y + p.h));
    const out = Math.hypot(dx, dy);
    // Inside counts first, then the nearest edge within the slack.
    if (out <= slack && out < bestOut) {
      best = i;
      bestOut = out;
    }
  });
  return best;
}

/** The middle of a place (scene units). */
export const middleOf = (p: Place) => ({ x: p.x + p.w / 2, y: p.y + p.h / 2 });
