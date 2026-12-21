/**
 * The class's camera on the 3D table. A camera is still a box of board
 * (`Camera`: its middle and its spans, the class's own message), so the
 * instructor's view, "Look here" and following the car work as before; this
 * says where the 3D camera stands to see that box, and which board point is
 * under a spot on the screen.
 *
 * The camera looks straight down (`tilt` 0) or leans back (up to
 * `MAX_TILT`), so the cars stand up, and it can turn (`turn`, the board's
 * bearing at the top of the screen; 0 is north up). Moving the camera over
 * the board moves the picture by the same amount, so a point can be kept
 * under a finger exactly.
 */
import type { Point } from "@workspace/live-protocol/board";
import { type Camera, MAX_TILT } from "@workspace/live-protocol/room";

import { clampCamera, fitBox, MAX_SPAN, MIN_SPAN } from "./board-view";

/** The lens's height, in degrees (the main site's board uses the same). */
export const FOV = 32;
/** How far the camera leans back from straight down, in radians. */
export const TILT = 0.8;

/** The angles the instructor picks from (docs/live/live-together.md). */
export const ANGLES = [
  { id: "top", tilt: 0, label: "From above", short: "Top" },
  { id: "angled", tilt: TILT, label: "Angled", short: "Angled" },
  { id: "low", tilt: 1.12, label: "Low, near the road", short: "Low" },
] as const;
export type AngleId = (typeof ANGLES)[number]["id"];

const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);

export const tiltOf = (camera: Camera) =>
  Math.min(MAX_TILT, Math.max(0, camera.tilt ?? TILT));
export const turnOf = (camera: Camera) => camera.turn ?? 0;

/** The nearest of the named angles to a camera's lean. */
export function angleOf(camera: Camera): AngleId {
  const t = tiltOf(camera);
  let best: AngleId = "angled";
  let gap = Infinity;
  for (const a of ANGLES) {
    if (Math.abs(a.tilt - t) < gap) {
      gap = Math.abs(a.tilt - t);
      best = a.id;
    }
  }
  return best;
}

/** The board turns in eighths. */
export const TURN_STEP = Math.PI / 4;

const COMPASS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];

/** The way the top of the screen faces: "east". */
export function facing(turn: number): string {
  const eighth = Math.round(turn / TURN_STEP);
  return COMPASS[((eighth % 8) + 8) % 8] ?? "north";
}

/** An angle in radians, kept between minus and plus half a turn. */
export function wrapTurn(turn: number): number {
  const full = Math.PI * 2;
  const t = (((turn + Math.PI) % full) + full) % full;
  return t - Math.PI;
}

/** The board's directions on screen: up the screen, and to its right. */
function axes(camera: Camera) {
  const t = turnOf(camera);
  return {
    f: { x: Math.sin(t), z: -Math.cos(t) },
    r: { x: Math.cos(t), z: Math.sin(t) },
  };
}

export type Rig = {
  position: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
};

/** Where the 3D camera stands, and where it looks, to show `camera`. */
export function rigFor(camera: Camera, aspect: number): Rig {
  const view = fitBox(camera, aspect);
  const distance = view.h / 2 / TAN;
  const tilt = tiltOf(camera);
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const { f } = axes(camera);
  return {
    position: [
      camera.x - f.x * distance * s,
      distance * c,
      camera.z - f.z * distance * s,
    ],
    target: [camera.x, 0, camera.z],
    up: [f.x * c, s, f.z * c],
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
  fx: number,
  fy: number,
): Point {
  const { position: p } = rigFor(camera, aspect);
  const safe = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  const tilt = tiltOf(camera);
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const { f, r } = axes(camera);
  const nx = (fx * 2 - 1) * TAN * safe;
  const ny = (1 - fy * 2) * TAN;
  // Looking: f * s down by c; right: r; the screen's up: f * c and s up.
  const ahead = s + ny * c;
  const dx = f.x * ahead + r.x * nx;
  const dy = -c + ny * s;
  const dz = f.z * ahead + r.z * nx;
  const t = dy < -1e-3 ? -p[1] / dy : (p[1] * 40) / Math.max(1e-3, ahead);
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
  scale = 1,
): Camera {
  const span = Math.max(start.w, start.h);
  const s =
    Math.min(MAX_SPAN, Math.max(MIN_SPAN, span * scale)) / Math.max(1, span);
  const sized = { ...start, w: start.w * s, h: start.h * s };
  const under = groundAt(sized, aspect, fx, fy);
  return clampCamera({
    ...sized,
    x: sized.x + at.x - under.x,
    z: sized.z + at.z - under.z,
  });
}

/**
 * The camera behind a car, turning with it: the car low on the screen and
 * the road ahead above it, as a driving instructor sees it from the back
 * seat.
 */
export function behind(
  car: { x: number; z: number; heading: number },
  span: number,
  tilt: number,
): Camera {
  const ahead = span * 0.22;
  return {
    x: car.x + Math.sin(car.heading) * ahead,
    z: car.z - Math.cos(car.heading) * ahead,
    w: span,
    h: span,
    tilt,
    turn: wrapTurn(car.heading),
    chase: true,
  };
}
