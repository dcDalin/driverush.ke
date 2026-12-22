/**
 * The class board's geometry on a screen: cameras as boxes of board
 * (metres), fitted to each screen's shape; which way a piece faces where it
 * is put down; ink as `perfect-freehand` outlines. Pure, so it is tested
 * without a browser.
 */
import { BOARD_CARS, type BoardCarId } from "@workspace/board-core/cars";
import { BOUNDS } from "@workspace/board-core/full-board";
import { laneBearing, lanePoint } from "@workspace/board-core/geometry";
import type {
  InkColour,
  PieceKind,
  Point,
  Pose2,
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

/**
 * Where a class opens: the roundabout and the start of its approaches,
 * near enough that a car reads at a glance (owner, 2026-12-21: "the board
 * is huge and the cars are small"); the map shows the rest.
 */
export const ROUNDABOUT: Camera = { x: 0, z: -4, w: 72, h: 72 };

export const MIN_SPAN = 12;
/** The usual lean of the 3D camera (`TILT` in `camera-3d.ts`). */
const TILT_USUAL = 0.8;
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
  const fromTurn = from.turn ?? 0;
  // The short way round: a quarter turn left, not three right.
  let gap = (to.turn ?? 0) - fromTurn;
  gap = Math.atan2(Math.sin(gap), Math.cos(gap));
  let turn = fromTurn + gap * k;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  return {
    x: mix(from.x, to.x),
    z: mix(from.z, to.z),
    w: mix(from.w, to.w),
    h: mix(from.h, to.h),
    tilt: mix(from.tilt ?? TILT_USUAL, to.tilt ?? TILT_USUAL),
    turn,
    ...(to.chase ? { chase: true } : {}),
  };
}

export function sameCamera(a: Camera, b: Camera, within = 0.05): boolean {
  const turnGap = Math.abs(
    Math.atan2(
      Math.sin((a.turn ?? 0) - (b.turn ?? 0)),
      Math.cos((a.turn ?? 0) - (b.turn ?? 0)),
    ),
  );
  return (
    Math.abs(a.x - b.x) < within &&
    Math.abs(a.z - b.z) < within &&
    Math.abs(a.w - b.w) < within &&
    Math.abs(a.h - b.h) < within &&
    Math.abs((a.tilt ?? TILT_USUAL) - (b.tilt ?? TILT_USUAL)) < 0.002 &&
    turnGap < 0.002
  );
}

/**
 * Which way something put down here faces: with the traffic of the lane
 * it is in (round the ring clockwise, as Kenya drives), otherwise up the
 * board.
 */
export { headingAt } from "@workspace/live-protocol/footprint";

/** Size of each piece on the board, metres (length along its heading). */
export const PIECE_WORDS: Record<PieceKind, string> = {
  car: "Car",
  "flipped-car": "Upside-down car",
  "broken-down": "Broken-down car",
  triangle: "Warning triangle",
  cone: "Cone",
  pedestrian: "Pedestrian",
};

/** A vehicle's name in a sentence: "lorry", but "SUV". */
const inSentence = (label: string) =>
  label === label.toUpperCase() ? label : label.toLowerCase();

/**
 * A piece's name: a car by its vehicle ("Lorry", "Broken-down van",
 * "Upside-down SUV"), the rest by what they are.
 */
export function pieceName(kind: PieceKind, model?: BoardCarId): string {
  const label = BOARD_CARS.find((c) => c.id === (model ?? "saloon"))?.label;
  if (!label) return PIECE_WORDS[kind];
  if (kind === "car") return label;
  if (kind === "flipped-car") return `Upside-down ${inSentence(label)}`;
  if (kind === "broken-down") return `Broken-down ${inSentence(label)}`;
  return PIECE_WORDS[kind];
}

/**
 * Car colours a piece may take, as CSS colours of the design system. No
 * black or other dark paint (owner, 2026-12-21): a dark car is lost on the
 * board's black tarmac.
 */
export const CAR_COLOURS: Record<string, string> = {
  blue: "var(--color-plate-blue)",
  amber: "var(--color-amber)",
  green: "var(--color-kenya-green)",
  white: "var(--color-paper)",
  silver: "#c3c8cf",
  red: "#c8231c",
  plain: "var(--color-paper-3)",
};

/**
 * The same paints for the 3D table, which can't read CSS: the light theme's
 * values, since the table looks the same in both.
 */
export const CAR_PAINT: Record<string, string> = {
  blue: "#2554d8",
  amber: "#e6a100",
  green: "#1e8449",
  white: "#f2f2f0",
  silver: "#c3c8cf",
  red: "#c8231c",
  plain: "#c9ccd1",
};

export const INK_PAINT: Record<InkColour, string> = {
  rush: "#e5243b",
  blue: "#2554d8",
  amber: "#f2b10c",
  green: "#1e8449",
  ink: "#0b0d12",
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

/** A stroke's filled outline (board metres), as perfect-freehand draws it. */
export function strokeOutline(
  flat: readonly number[],
  width: Stroke["width"],
  live = false,
): [number, number][] {
  return getStroke(pairs(flat), {
    size: PEN_METRES[width],
    thinning: 0.35,
    smoothing: 0.6,
    streamline: 0.45,
    simulatePressure: false,
    last: !live,
  }) as [number, number][];
}

/** An arrowhead at the end of a stroke, pointing the way it was drawn: its three corners. */
export function arrowHeadPoints(
  flat: readonly number[],
  width: Stroke["width"],
): [number, number][] | null {
  const points = pairs(flat);
  const tip = points.at(-1);
  if (!tip) return null;
  // Look back far enough for the line's real direction, not the last wobble.
  let back = points.at(-2);
  for (let i = points.length - 2; i >= 0; i -= 1) {
    const p = points[i]!;
    back = p;
    if (Math.hypot(tip[0] - p[0], tip[1] - p[1]) > 2.5) break;
  }
  if (!back) return null;
  const angle = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
  const size = 1.6 + PEN_METRES[width] * 1.6;
  const wing = (turn: number): [number, number] => [
    tip[0] - Math.cos(angle + turn) * size,
    tip[1] - Math.sin(angle + turn) * size,
  ];
  return [tip, wing(0.5), wing(-0.5)];
}

/** How far a point is from a stroke's line (board metres). */
export function distanceToStroke(flat: readonly number[], at: Point): number {
  const points = pairs(flat);
  let best = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!;
    const b = points[i + 1] ?? a;
    const vx = b[0] - a[0];
    const vz = b[1] - a[1];
    const len = vx * vx + vz * vz;
    const t =
      len === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((at.x - a[0]) * vx + (at.z - a[1]) * vz) / len),
          );
    best = Math.min(
      best,
      Math.hypot(at.x - (a[0] + vx * t), at.z - (a[1] + vz * t)),
    );
  }
  return best;
}

/** Degrees for an SVG rotate from a compass bearing (0 up the board). */
export const degrees = (heading: number) => (heading * 180) / Math.PI;

/** "1:05" for a turn's time left. */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Where a class's car starts when the instructor has set no start. */
export function defaultStart(): Pose2 {
  const at = lanePoint("S", "approach", 1, 46);
  return { x: at.x, z: at.z, heading: laneBearing("S", "approach") };
}

/** The ids the move tool gives the school car and the finish, beside pieces'. */
export const SCHOOL_CAR = "@car";
export const FINISH = "@finish";

/** How near the finish a tap picks it, and the car counts as there, metres. */
export { FINISH_REACH } from "@workspace/live-protocol/footprint";

/** Where the school car stands while nobody drives it. */
export function parkedCar(room: {
  car: Pose2 | null;
  board: { start: Pose2 | null };
}): Pose2 {
  return room.car ?? room.board.start ?? defaultStart();
}
