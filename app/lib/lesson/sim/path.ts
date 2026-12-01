/**
 * A path on the flat for the physics to follow (`drive.ts`): straight runs
 * between points. Corners are left sharp on purpose: a driver aiming a
 * little ahead (pure pursuit) and a car's turning circle round them, as
 * real driving does.
 */
export type Path = {
  points: readonly { x: number; y: number }[];
  /** Distance along the path at each point (units). */
  at: readonly number[];
  length: number;
};

export function pathOf(points: readonly { x: number; y: number }[]): Path {
  const at = [0];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    at.push(at[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { points, at, length: at.at(-1) ?? 0 };
}

/** Where `s` along the path is, and which way the path goes there (radians). */
export function pathAt(
  path: Path,
  s: number,
): { x: number; y: number; angle: number } {
  const { points, at } = path;
  if (points.length < 2) {
    const p = points[0] ?? { x: 0, y: 0 };
    return { ...p, angle: 0 };
  }
  // Past either end, the path goes on straight.
  let i = at.findIndex((d) => d > s);
  if (i === -1) i = points.length - 1;
  if (i === 0) i = 1;
  const a = points[i - 1]!;
  const b = points[i]!;
  const span = at[i]! - at[i - 1]! || 1;
  const k = (s - at[i - 1]!) / span;
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}

/**
 * How far along the path a point is, looking near `hint` (so a path that
 * comes back past itself is not confused).
 */
export function projectOnto(
  path: Path,
  x: number,
  y: number,
  hint: number,
): number {
  const { points, at } = path;
  let best = hint;
  let bestD = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    let k = ((x - a.x) * dx + (y - a.y) * dy) / len2;
    const first = i === 1;
    const last = i === points.length - 1;
    if (!first) k = Math.max(0, k);
    if (!last) k = Math.min(1, k);
    const px = a.x + dx * k;
    const py = a.y + dy * k;
    const s = at[i - 1]! + k * Math.sqrt(len2);
    // Stay near where it was: a jump back or far ahead costs.
    const d = Math.hypot(x - px, y - py) + Math.abs(s - hint) * 0.02;
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
