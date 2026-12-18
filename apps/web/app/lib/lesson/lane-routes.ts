/**
 * The ways out of one approach lane of the Model Town Board's roundabout,
 * for `<LaneRoutes>` (and `<BoardLanes>`, the same block): the answers the
 * learner picks from, which of them the lane may take (`LANE_OPTIONS`, the
 * board trainer's own table), and the line each one drives, worked out by
 * the board's own `lanePath`. No React, so the lines can be tested: every
 * one keeps left, goes round clockwise and leaves into the left lanes.
 */
import {
  armForTurn,
  ARMS,
  type LaneRule,
  laneRules,
  rulesFor,
  type Turn,
  type Vec,
} from "@workspace/board-core/geometry";
import { lanePath } from "@workspace/board-core/lane-paths";

export type Way = {
  key: string;
  turn: Turn;
  /** The angle schools count for it. */
  degrees: number;
  /** Full circles before it leaves. */
  loops: number;
  /** As the feedback names it. */
  label: string;
  /** On a small tile, under its degrees. */
  short: string;
};

/** Every way out a board lane could have, in the order schools say them. */
export const WAYS: readonly Way[] = [
  {
    key: "straight-0",
    turn: "straight",
    degrees: 0,
    loops: 0,
    label: "Straight (0°)",
    short: "Straight",
  },
  {
    key: "left-90",
    turn: "left",
    degrees: 90,
    loops: 0,
    label: "Left (90°)",
    short: "Left",
  },
  {
    key: "right-90",
    turn: "right",
    degrees: 90,
    loops: 0,
    label: "Right (90°)",
    short: "Right",
  },
  {
    key: "right-90-lane4",
    turn: "right",
    degrees: 90,
    loops: 0,
    label: "Right (90°), moving to lane 4",
    short: "Right, via lane 4",
  },
  {
    key: "back-180",
    turn: "back",
    degrees: 180,
    loops: 0,
    label: "Back (180°)",
    short: "Back",
  },
  {
    key: "left-270",
    turn: "left",
    degrees: 270,
    loops: 1,
    label: "Once round, then left (270°)",
    short: "Round, then left",
  },
  {
    key: "straight-360",
    turn: "straight",
    degrees: 360,
    loops: 1,
    label: "Once round, then straight (360°)",
    short: "Round, then straight",
  },
];

/**
 * A way out's key. Lane 3 of the three-lane road has two right turns (into
 * lane 3, or moving to lane 4 first), so the second has its own.
 */
export const keyOf = (
  rule: Pick<LaneRule, "turn" | "degrees" | "ring">,
  lanes: number,
) =>
  lanes === 3 && rule.turn === "right" && rule.ring === 4
    ? "right-90-lane4"
    : `${rule.turn}-${rule.degrees}`;

/** The ways offered for a road: the four-lane has no "via lane 4", the three-lane no 360°. */
export function waysFor(lanes: number): Way[] {
  return WAYS.filter((w) =>
    lanes === 4 ? w.key !== "right-90-lane4" : w.key !== "straight-360",
  );
}

/** The keys of the ways a lane may take. */
export function rightWays(lanes: number, lane: number): Set<string> {
  return new Set(laneRules(lanes, lane).map((r) => keyOf(r, lanes)));
}

/** Which road of the board each lane count is: the dual carriageway or the three-lane road. */
export const armFor = (lanes: number): "S" | "W" => (lanes === 3 ? "W" : "S");

/** Where a drawn line starts and ends, metres from the roundabout's centre. */
export const START_ALONG = 33;
export const END_ALONG = 27;

export type WayLine = {
  key: string;
  legal: boolean;
  /** Board metres (x east, z south). */
  points: Vec[];
  degrees: number;
  /** The roundabout lane it goes round in. */
  ring: number;
  /** The lane of the road out it leaves in. */
  exit: number;
};

/**
 * The line one way drives from one lane: the lane's own option when it has
 * it, otherwise the same turn made from that lane as it stands (the ring
 * lane with its number), so a wrong pick is drawn where it would really go.
 */
export function wayLine(lanes: number, lane: number, key: string): WayLine {
  const arm = armFor(lanes);
  const way = WAYS.find((w) => w.key === key) ?? WAYS[0]!;
  const rule = laneRules(lanes, lane).find((r) => keyOf(r, lanes) === key);
  const outLanes = ARMS[armForTurn(arm, way.turn)].lanes;
  const ring = rule?.ring ?? (key === "right-90-lane4" ? 4 : lane);
  const exit = rule?.exit ?? Math.min(ring, outLanes);
  // `lanePath` adds the loop of the option it finds for this ring lane;
  // the loops this way wants are made up from there.
  const found = rulesFor(lanes, lane, way.turn, ring)[0];
  const extra = way.loops - (found?.fullCircle ? 1 : 0);
  const points = lanePath(arm, lane, way.turn, START_ALONG, END_ALONG, extra, {
    ring,
    exit,
  });
  return {
    key,
    legal: Boolean(rule),
    points,
    degrees: way.degrees,
    ring,
    exit,
  };
}

/** How long a line is, in metres. */
export function lineLength(points: readonly Vec[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

/** The point `share` (0 to 1) of the way along a line, and which way it faces (radians, SVG). */
export function pointAlong(
  points: readonly Vec[],
  share: number,
): { x: number; z: number; angle: number } {
  const total = lineLength(points);
  let left = Math.max(0, Math.min(1, share)) * total;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const step = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= step || i === points.length - 1) {
      const t = step === 0 ? 0 : Math.min(1, left / step);
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        angle: Math.atan2(b.z - a.z, b.x - a.x),
      };
    }
    left -= step;
  }
  const last = points.at(-1) ?? { x: 0, z: 0 };
  return { ...last, angle: 0 };
}

/** The board's part each road's picture shows: the roundabout and its road in. */
export const VIEWS = {
  S: { x0: -30, x1: 30, z0: -28, z1: 34 },
  W: { x0: -34, x1: 28, z0: -30, z1: 30 },
} as const;
