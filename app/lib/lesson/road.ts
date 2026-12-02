/**
 * The geometry of the theory course's road (`theory-road.tsx`): where each
 * stop sits, the road between them, and where a car is after driving any
 * distance along it. Pure numbers, in the drawing's own units (a 360-wide
 * canvas), so the drawing, the car and the tests all agree.
 *
 * The road runs down the page. Stops alternate between a left and a right
 * line; the road is straight (heading down) through every stop and sweeps
 * across in an S between them. A chapter's first stop has a straight run-in
 * above it, where the chapter's gantry sign spans the road.
 *
 * Kenya drives on the left: heading down the page, the driver's left is the
 * viewer's right, so the car's lane is the one on the right of the drawing.
 */
export const ROAD = {
  /** The canvas's width; everything else is in the same units. */
  width: 360,
  /** The two lines stops sit on. */
  left: 112,
  right: 248,
  /** Asphalt, edge to edge. */
  roadWidth: 64,
  /** From the centre line to the middle of the car's lane. */
  lane: 15,
  /**
   * Down the page from one stop to the next. On the flat: the camera sees
   * it from 35 degrees up (`iso.ts`), so the page shows a little over half.
   */
  step: 270,
  /** Above the first stop, and below the last. */
  top: 240,
  bottom: 200,
  /** The straight run-in above a chapter's first stop (its gantry's place). */
  gate: 190,
} as const;

export type Point = { x: number; y: number };

export type RoadStop = Point & {
  /** Which line it sits on: its label goes on the other side. */
  side: "left" | "right";
  /** A chapter's first stop: the gantry sits above it, at `gateY`. */
  gateY?: number;
};

/** One piece of the road's centre line. */
type Piece =
  | { kind: "line"; from: Point; to: Point }
  | { kind: "curve"; from: Point; c1: Point; c2: Point; to: Point };

export type Road = {
  stops: RoadStop[];
  height: number;
  /** The centre line as an SVG path, from the top edge to the bottom edge. */
  path: string;
  /** Sampled along the centre line, for driving. */
  samples: Sample[];
  /** How far along the centre line each stop is. */
  stopAt: number[];
  length: number;
};

type Sample = Point & { at: number; angle: number };

/** A pose on the road: where, and the heading in degrees (0 = down the page). */
export type Pose = Point & { angle: number };

const SAMPLES_PER_CURVE = 28;

function curvePoint(p: Extract<Piece, { kind: "curve" }>, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p.from.x + b * p.c1.x + c * p.c2.x + d * p.to.x,
    y: a * p.from.y + b * p.c1.y + c * p.c2.y + d * p.to.y,
  };
}

/**
 * Lays out a road through `count` stops. `chapterStarts` are the indexes of
 * each chapter's first stop (0 is always one). With a `horizon`, the road
 * starts that much further down (the first gantry and stop with it).
 */
export function layoutRoad(
  count: number,
  chapterStarts: readonly number[],
  /** Extra room above the road, for a horizon drawn there. */
  horizon = 0,
): Road {
  const starts = new Set([0, ...chapterStarts]);
  const stops: RoadStop[] = [];
  let y = 0;
  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? "left" : "right";
    if (starts.has(i)) {
      // Room for the gantry: the first stop's is the top margin.
      y += i === 0 ? ROAD.top + horizon : ROAD.step + ROAD.gate;
      stops.push({
        x: ROAD[side],
        y,
        side,
        gateY: y - (i === 0 ? ROAD.top * 0.55 : ROAD.gate * 0.62),
      });
    } else {
      y += ROAD.step;
      stops.push({ x: ROAD[side], y, side });
    }
  }
  const height = y + ROAD.bottom;

  // The centre line: in from the top edge, an S between stops (straight for
  // a chapter's run-in), and out of the bottom edge.
  const pieces: Piece[] = [];
  const first = stops[0];
  if (first) {
    pieces.push({ kind: "line", from: { x: first.x, y: horizon }, to: first });
  }
  for (let i = 1; i < stops.length; i += 1) {
    const from = stops[i - 1]!;
    const stop = stops[i]!;
    const to =
      stop.gateY === undefined ? stop : { x: stop.x, y: stop.y - ROAD.gate };
    const pull = (to.y - from.y) * 0.5;
    pieces.push({
      kind: "curve",
      from,
      c1: { x: from.x, y: from.y + pull },
      c2: { x: to.x, y: to.y - pull },
      to,
    });
    if (to !== stop) pieces.push({ kind: "line", from: to, to: stop });
  }
  const last = stops.at(-1);
  if (last) {
    pieces.push({ kind: "line", from: last, to: { x: last.x, y: height } });
  }

  let path = "";
  const points: Point[] = [];
  for (const piece of pieces) {
    if (path === "") path = `M ${piece.from.x} ${piece.from.y}`;
    if (piece.kind === "line") {
      path += ` L ${piece.to.x} ${piece.to.y}`;
      if (points.length === 0) points.push(piece.from);
      points.push(piece.to);
    } else {
      path += ` C ${piece.c1.x} ${piece.c1.y}, ${piece.c2.x} ${piece.c2.y}, ${piece.to.x} ${piece.to.y}`;
      if (points.length === 0) points.push(piece.from);
      for (let s = 1; s <= SAMPLES_PER_CURVE; s += 1) {
        points.push(curvePoint(piece, s / SAMPLES_PER_CURVE));
      }
    }
  }

  // Distance along the line, and the heading at each sample.
  const samples: Sample[] = [];
  let at = 0;
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (prev) at += Math.hypot(p.x - prev.x, p.y - prev.y);
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    // 0 heading down the page, positive turning towards the viewer's left.
    const angle = (Math.atan2(-(b.x - a.x), b.y - a.y) * 180) / Math.PI;
    samples.push({ ...p, at, angle });
  });
  const stopAt = stops.map((stop) => {
    const found = samples.find((s) => s.x === stop.x && s.y === stop.y);
    return found ? found.at : 0;
  });
  return { stops, height, path, samples, stopAt, length: at };
}

/**
 * Where a car is `distance` along the road, in its lane (left of its
 * heading: Kenya drives on the left).
 */
export function poseAt(road: Road, distance: number): Pose {
  const { samples } = road;
  const d = Math.max(0, Math.min(road.length, distance));
  let hi = samples.findIndex((s) => s.at >= d);
  if (hi <= 0) hi = Math.min(1, samples.length - 1);
  const a = samples[hi - 1] ?? samples[0]!;
  const b = samples[hi] ?? a;
  const span = b.at - a.at;
  const t = span > 0 ? (d - a.at) / span : 0;
  const angle = a.angle + (b.angle - a.angle) * t;
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  // Left of a heading down the page is the viewer's right (+x).
  const rad = (angle * Math.PI) / 180;
  return {
    x: x + Math.cos(rad) * ROAD.lane,
    y: y + Math.sin(rad) * ROAD.lane,
    angle,
  };
}

/** Where the car parks at a stop. */
export function poseAtStop(road: Road, index: number): Pose {
  const stop = road.stops[index];
  // The road is straight through a stop: parked square, in its lane.
  return stop
    ? { x: stop.x + ROAD.lane, y: stop.y, angle: 0 }
    : poseAt(road, 0);
}

/** Starts gently, cruises, brakes gently (0 to 1). */
export function driveEase(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * How long a drive of `distance` takes (ms): never rushed, and never long
 * enough to keep a learner waiting (1.4 s at most, and a tap skips it).
 */
export function driveDuration(distance: number): number {
  return Math.round(Math.max(700, Math.min(1400, distance * 2)));
}
