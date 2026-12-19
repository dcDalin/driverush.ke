/**
 * The class board's geometry on a screen: cameras as boxes of board
 * (metres), fitted to each screen's shape; which way a piece faces where it
 * is put down; ink as `perfect-freehand` outlines. Pure, so it is tested
 * without a browser.
 */
import { BOUNDS } from "@workspace/board-core/full-board";
import { laneBearing, locate } from "@workspace/board-core/geometry";
import type {
  InkColour,
  PieceKind,
  Point,
  Stroke,
} from "@workspace/live-protocol/board";
import type { Camera } from "@workspace/live-protocol/room";
import { getStroke } from "perfect-freehand";

export type ViewBox = { x: number; z: number; w: number; h: number };

/** The whole board, with a little room round it. */
export const WHOLE_BOARD: Camera = {
  x: (BOUNDS.x0 + BOUNDS.x1) / 2,
  z: (BOUNDS.z0 + BOUNDS.z1) / 2,
  w: BOUNDS.x1 - BOUNDS.x0 + 6,
  h: BOUNDS.z1 - BOUNDS.z0 + 6,
};

/** Where a class opens: the roundabout and its approaches. */
export const ROUNDABOUT: Camera = { x: 0, z: -4, w: 110, h: 110 };

export const MIN_SPAN = 12;
export const MAX_SPAN = 260;

/** The camera's box fitted whole inside a screen of `aspect` (width / height). */
export function fitBox(camera: Camera, aspect: number): ViewBox {
  const safe = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  let w = camera.w;
  let h = camera.h;
  if (w / h < safe) w = h * safe;
  else h = w / safe;
  return { x: camera.x - w / 2, z: camera.z - h / 2, w, h };
}

export function viewBoxAttr(v: ViewBox): string {
  return `${v.x.toFixed(2)} ${v.z.toFixed(2)} ${v.w.toFixed(2)} ${v.h.toFixed(2)}`;
}

/** The camera that shows exactly what a view box shows. */
export function cameraOf(v: ViewBox): Camera {
  return { x: v.x + v.w / 2, z: v.z + v.h / 2, w: v.w, h: v.h };
}

/**
 * Zoom by `factor` (above 1 closer) keeping the board point `at` where it
 * is on screen, and keep the centre on the board.
 */
export function zoomAt(camera: Camera, factor: number, at: Point): Camera {
  const span = Math.max(camera.w, camera.h);
  const f = Math.min(span / MIN_SPAN, Math.max(span / MAX_SPAN, factor));
  return clampCamera({
    x: at.x + (camera.x - at.x) / f,
    z: at.z + (camera.z - at.z) / f,
    w: camera.w / f,
    h: camera.h / f,
  });
}

export function panBy(camera: Camera, dx: number, dz: number): Camera {
  return clampCamera({ ...camera, x: camera.x - dx, z: camera.z - dz });
}

export function clampCamera(camera: Camera): Camera {
  return {
    ...camera,
    x: Math.min(BOUNDS.x1, Math.max(BOUNDS.x0, camera.x)),
    z: Math.min(BOUNDS.z1, Math.max(BOUNDS.z0, camera.z)),
  };
}

/** Part of the way from one camera to another, for a smooth move. */
export function easeCamera(from: Camera, to: Camera, t: number): Camera {
  const k = Math.min(1, Math.max(0, t));
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    x: mix(from.x, to.x),
    z: mix(from.z, to.z),
    w: mix(from.w, to.w),
    h: mix(from.h, to.h),
  };
}

export function sameCamera(a: Camera, b: Camera, within = 0.05): boolean {
  return (
    Math.abs(a.x - b.x) < within &&
    Math.abs(a.z - b.z) < within &&
    Math.abs(a.w - b.w) < within &&
    Math.abs(a.h - b.h) < within
  );
}

/**
 * Which way something put down here faces: with the traffic of the lane
 * it is in (round the ring clockwise, as Kenya drives), otherwise up the
 * board.
 */
export function headingAt(x: number, z: number): number {
  const where = locate(x, z);
  if (where.kind === "arm") return laneBearing(where.arm, where.side);
  if (where.kind === "ring") return where.bearing + Math.PI / 2;
  return 0;
}

/** Size of each piece on the board, metres (length along its heading). */
export const PIECE_SIZE: Record<PieceKind, { length: number; width: number }> =
  {
    car: { length: 4.2, width: 1.8 },
    "flipped-car": { length: 4.2, width: 1.8 },
    "broken-down": { length: 4.2, width: 1.8 },
    triangle: { length: 0.9, width: 0.9 },
    cone: { length: 0.7, width: 0.7 },
    pedestrian: { length: 0.8, width: 0.8 },
  };

export const PIECE_WORDS: Record<PieceKind, string> = {
  car: "Car",
  "flipped-car": "Overturned car",
  "broken-down": "Broken-down car",
  triangle: "Warning triangle",
  cone: "Cone",
  pedestrian: "Pedestrian",
};

/** Car colours a piece may take, as CSS colours of the design system. */
export const CAR_COLOURS: Record<string, string> = {
  blue: "var(--color-plate-blue)",
  amber: "var(--color-amber)",
  green: "var(--color-kenya-green)",
  white: "var(--color-paper)",
  black: "var(--color-ink)",
  plain: "var(--color-paper-3)",
};

export const INK: Record<InkColour, { css: string; label: string }> = {
  rush: { css: "var(--color-rush)", label: "Red" },
  blue: { css: "var(--color-plate-blue)", label: "Blue" },
  amber: { css: "var(--color-amber)", label: "Yellow" },
  green: { css: "var(--color-kenya-green)", label: "Green" },
  ink: { css: "var(--color-ink)", label: "Black" },
};

/** Pen widths in metres on the board, by the stroke's width 1 to 3. */
export const PEN_METRES = { 1: 0.5, 2: 0.9, 3: 1.6 } as const;

/**
 * The points of a stroke, kept only where it moved at least `step` metres,
 * as the flat x, z list an `ink.add` sends.
 */
export function thinStroke(points: Point[], step = 0.35): number[] {
  const out: number[] = [];
  let last: Point | null = null;
  for (const p of points) {
    if (!last || Math.hypot(p.x - last.x, p.z - last.z) >= step) {
      out.push(p.x, p.z);
      last = p;
    }
  }
  const end = points.at(-1);
  if (end && last && (end.x !== last.x || end.z !== last.z)) {
    out.push(end.x, end.z);
  }
  return out;
}

const pairs = (flat: readonly number[]): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    out.push([flat[i]!, flat[i + 1]!]);
  }
  return out;
};

/** A stroke's filled outline as an SVG path (board metres). */
export function strokePath(
  flat: readonly number[],
  width: Stroke["width"],
  live = false,
): string {
  const outline = getStroke(pairs(flat), {
    size: PEN_METRES[width],
    thinning: 0.35,
    smoothing: 0.6,
    streamline: 0.45,
    simulatePressure: false,
    last: !live,
  });
  if (outline.length < 2) return "";
  const [first, ...rest] = outline;
  return `M${first![0].toFixed(2)} ${first![1].toFixed(2)}${rest
    .map(([x, z]) => `L${x.toFixed(2)} ${z.toFixed(2)}`)
    .join("")}Z`;
}

/** An arrowhead at the end of a stroke, pointing the way it was drawn. */
export function arrowHead(
  flat: readonly number[],
  width: Stroke["width"],
): string {
  const points = pairs(flat);
  const tip = points.at(-1);
  if (!tip) return "";
  // Look back far enough for the line's real direction, not the last wobble.
  let back = points.at(-2);
  for (let i = points.length - 2; i >= 0; i -= 1) {
    const p = points[i]!;
    back = p;
    if (Math.hypot(tip[0] - p[0], tip[1] - p[1]) > 2.5) break;
  }
  if (!back) return "";
  const angle = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
  const size = 1.6 + PEN_METRES[width] * 1.6;
  const wing = (turn: number) =>
    `${(tip[0] - Math.cos(angle + turn) * size).toFixed(2)} ${(
      tip[1] -
      Math.sin(angle + turn) * size
    ).toFixed(2)}`;
  return `M${tip[0].toFixed(2)} ${tip[1].toFixed(2)}L${wing(0.5)}L${wing(-0.5)}Z`;
}

/** Degrees for an SVG rotate from a compass bearing (0 up the board). */
export const degrees = (heading: number) => (heading * 180) / Math.PI;

/** "1:05" for a turn's time left. */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
