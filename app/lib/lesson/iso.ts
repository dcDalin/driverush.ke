/**
 * The theory scenes' camera: one height for every scene, looking down at
 * `PITCH` degrees, turned about the upright by a scene's own `yaw`. Scenes
 * are still laid out on the flat (x to the right, y towards you, as the
 * old top-down drawings were), and this turns that flat into the picture:
 *
 *  - the ground is one SVG `matrix()` (`ground`), so roads, lines and
 *    textures are drawn as before and come out foreshortened;
 *  - anything standing up (a car, a sign, a person) is drawn inside
 *    `upright` at its spot on the ground, which undoes the ground's
 *    squash so it stands straight in the picture;
 *  - a vehicle's picture is chosen by where it heads relative to the
 *    camera (`frameOf`): the pictures were taken from this same camera
 *    (`scripts/build-lesson-iso.mjs`), so a car on the road and the road
 *    under it agree.
 *
 * Integer-free trigonometry is fine here: every number goes through
 * `round` before it reaches the markup, so the server and the browser
 * write the same digits (no hydration warnings).
 */

/** Degrees above the ground the camera looks down from. */
export const PITCH = 35;

/** How many pictures each vehicle has, round the circle. */
export const FRAMES = 16;
export const FRAME_STEP = 360 / FRAMES;

const RAD = Math.PI / 180;

export const round = (n: number, places = 3) => {
  const f = 10 ** places;
  const r = Math.round(n * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

export type Camera = {
  /** Degrees the flat is turned, clockwise in the picture. */
  yaw: number;
  /** `matrix(a b c d e f)` coefficients for the ground (without e, f). */
  a: number;
  b: number;
  c: number;
  d: number;
  /** How much of a height shows in the picture (cos of the pitch). */
  rise: number;
  /** Ground to picture. */
  project: (x: number, y: number, z?: number) => [number, number];
  /** SVG `transform` for the ground group. */
  ground: string;
  /** SVG `transform` that stands a thing up at its spot on the ground. */
  upright: string;
  /** Which way along the ground is "away from you" in the picture. */
  depth: (x: number, y: number) => number;
};

export function camera(yaw = 0, pitch = PITCH): Camera {
  const t = yaw * RAD;
  const s = Math.sin(pitch * RAD);
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  // x' = x cos − y sin ; y' = (x sin + y cos) · s
  const a = cos;
  const c = -sin;
  const b = sin * s;
  const d = cos * s;
  const rise = Math.cos(pitch * RAD);
  // The inverse of [a c; b d] (its determinant is s).
  const ia = d / s;
  const ib = -b / s;
  const ic = -c / s;
  const id = a / s;
  const m = (...n: number[]) => n.map((v) => round(v, 5)).join(" ");
  return {
    yaw,
    a,
    b,
    c,
    d,
    rise,
    project: (x, y, z = 0) => [a * x + c * y, b * x + d * y - z * rise],
    ground: `matrix(${m(a, b, c, d, 0, 0)})`,
    upright: `matrix(${m(ia, ib, ic, id, 0, 0)})`,
    depth: (x, y) => x * sin + y * cos,
  };
}

/**
 * The picture of a vehicle heading `heading` degrees (clockwise on the
 * flat, 0 = to the right), as seen by a camera turned `yaw`: the frame
 * number, 0 to FRAMES - 1. Frame 0 is the vehicle side-on, nose right.
 */
export function frameOf(heading: number, yaw: number): number {
  const rel = (((heading + yaw) % 360) + 360) % 360;
  return Math.round(rel / FRAME_STEP) % FRAMES;
}

/** The box a flat `w` by `h` (and things `top` tall on it) fills in the picture. */
export function boundsOf(
  cam: Camera,
  w: number,
  h: number,
  options: { top?: number; slab?: number } = {},
) {
  const corners = [
    cam.project(0, 0),
    cam.project(w, 0),
    cam.project(0, h),
    cam.project(w, h),
  ];
  const xs = corners.map((p) => p[0]);
  const ys = corners.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys) - (options.top ?? 0) * cam.rise;
  const maxY = Math.max(...ys) + (options.slab ?? 0);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * The slab's sides: the edges of the flat that face you, each as a
 * polygon dropping `depth` down the picture, darker the more it turns
 * away from the light (which comes from the top left).
 */
export function slabSides(cam: Camera, w: number, h: number, depth: number) {
  const corners: [number, number][] = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const sides: { points: string; light: number }[] = [];
  for (let i = 0; i < 4; i += 1) {
    const [x1, y1] = corners[i]!;
    const [x2, y2] = corners[(i + 1) % 4]!;
    // Outward normal on the flat (corners run clockwise in the picture).
    const nx = y2 - y1;
    const ny = x1 - x2;
    const len = Math.hypot(nx, ny) || 1;
    // Facing you when the normal points down the picture.
    const facing = cam.b * (nx / len) + cam.d * (ny / len);
    if (facing <= 0.001) continue;
    const p1 = cam.project(x1, y1);
    const p2 = cam.project(x2, y2);
    const points = [p1, p2, [p2[0], p2[1] + depth], [p1[0], p1[1] + depth]]
      .map(([x, y]) => `${round(x!, 2)},${round(y!, 2)}`)
      .join(" ");
    // Light from the left: a side whose normal points right is in shade.
    const sx = cam.a * (nx / len) + cam.c * (ny / len);
    sides.push({ points, light: round(0.5 - sx * 0.35, 3) });
  }
  return sides;
}
