/**
 * The class's camera on the 3D table. A camera is still a box of board
 * (`Camera`: its middle and its spans, the class's own message), so the
 * instructor's view, "Look here" and following the car work as before; this
 * says where the 3D camera stands to see that box, and which board point is
 * under a spot on the screen.
 *
 * The camera never turns: north is always up the screen. It looks straight
 * down (`tilt` 0) or leans back to the south (`TILT`), so the cars stand up.
 * Moving the camera over the board moves the picture by the same amount, so
 * a point can be kept under a finger exactly.
 */
import type { Point } from "@workspace/live-protocol/board";
import type { Camera } from "@workspace/live-protocol/room";

import { clampCamera, fitBox, MAX_SPAN, MIN_SPAN } from "./board-view";

/** The lens's height, in degrees (the main site's board uses the same). */
export const FOV = 32;
/** How far the camera leans back from straight down, in radians. */
export const TILT = 0.8;

const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);

export type Rig = {
  position: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
};

/** Where the 3D camera stands, and where it looks, to show `camera`. */
export function rigFor(camera: Camera, aspect: number, tilt: number): Rig {
  const view = fitBox(camera, aspect);
  const distance = view.h / 2 / TAN;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  return {
    position: [camera.x, distance * c, camera.z + distance * s],
    target: [camera.x, 0, camera.z],
    up: [0, s, -c],
  };
}

/**
 * The board point under a spot on the screen, `fx` and `fy` from 0 to 1
 * across and down. A spot above the horizon gives the farthest point the
 * camera could see that way.
 */
export function groundAt(
  camera: Camera,
  aspect: number,
  tilt: number,
  fx: number,
  fy: number,
): Point {
  const { position: p } = rigFor(camera, aspect, tilt);
  const safe = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const nx = (fx * 2 - 1) * TAN * safe;
  const ny = (1 - fy * 2) * TAN;
  // forward (0, -c, -s), right (1, 0, 0), up (0, s, -c)
  const dx = nx;
  const dy = -c + ny * s;
  const dz = -s - ny * c;
  const t = dy < -1e-3 ? -p[1] / dy : (p[1] * 40) / Math.max(1e-3, -dz);
  return { x: p[0] + dx * t, z: p[2] + dz * t };
}

/**
 * The camera, `scale` times as wide as `start`, that keeps board point
 * `at` under the screen spot (`fx`, `fy`).
 */
export function keeping(
  start: Camera,
  at: Point,
  fx: number,
  fy: number,
  aspect: number,
  tilt: number,
  scale = 1,
): Camera {
  const span = Math.max(start.w, start.h);
  const s =
    Math.min(MAX_SPAN, Math.max(MIN_SPAN, span * scale)) / Math.max(1, span);
  const sized = { ...start, w: start.w * s, h: start.h * s };
  const under = groundAt(sized, aspect, tilt, fx, fy);
  return clampCamera({
    ...sized,
    x: sized.x + at.x - under.x,
    z: sized.z + at.z - under.z,
  });
}
