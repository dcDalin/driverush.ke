/**
 * How a lab with a long straight road is framed: across the picture on a
 * wide screen, turned into it on a phone (`usePhone`), so the phone gets
 * a picture about 2:1 rather than a thin strip. The turn is a sprite step
 * (22.5 degrees), so the drawn cars sit on the road.
 */
import { camera } from "~/lib/lesson/iso";

export const PHONE_YAW = -22.5;

type Flat = { x: number; y: number; w: number; h: number };

/**
 * The view of the road from `x0` to `x1` and `top` to `bottom` (the lab's
 * own units, before its flat is moved to start at 0), at `yaw`, with room
 * above for houses and trees.
 */
export function roadView(
  yaw: number,
  flat: Flat,
  x: [number, number],
  y: [number, number],
) {
  const cam = camera(yaw);
  const corners = [
    [x[0], y[0]],
    [x[1], y[0]],
    [x[0], y[1]],
    [x[1], y[1]],
  ].map(([px, py]) => cam.project(px! - flat.x, py! - flat.y));
  const xs = corners.map((c) => c[0]!);
  const ys = corners.map((c) => c[1]!);
  const top = Math.min(...ys) - 46;
  return {
    x: Math.min(...xs),
    y: top,
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) + 12 - top,
  };
}
