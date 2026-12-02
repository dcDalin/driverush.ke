/**
 * The dead-lights task (lesson 1.3): you are stopped at a crossroads whose
 * lights are not working, others come and go, and the learner presses Go.
 * The handbook's rule (p. 42): stop at the intersection, and proceed when
 * you know other turning and approaching vehicles, bicycles or pedestrians
 * have stopped.
 *
 * Each of the others is a track: where it is (the scene's own units, a
 * 360 by 300 picture) at each second of the loop. The scene animates the
 * tracks and the press is judged on the same numbers, so the two can never
 * disagree.
 */
import { judgedAt } from "./reaction";

/**
 * The loop's length. Everyone is stopped from about 8 to 12.3: a window
 * of about four seconds to see it and press Go (two was too tight to read).
 */
export const PERIOD = 14;

/** The crossroads: two 80-wide roads crossing at the middle of the picture. */
export const JUNCTION = {
  width: 360,
  height: 300,
  cx: 180,
  cy: 150,
  road: 80,
} as const;

/** The camera's turn: your arm comes at you from the front left. */
export const YAW = -22.5;

/** Lane middles. Kenya drives on the left. */
export const LANES = {
  /** Heading up the picture (you). */
  north: 160,
  /** Heading down (the car facing you). */
  south: 200,
  /** Heading left: traffic from your right. */
  west: 170,
  /** Heading right: traffic from your left. */
  east: 130,
} as const;

/** Where your car waits (its middle), and the line it waits at. */
export const YOUR_LINE = 196;
export const YOU = { x: LANES.north, y: 219, start: 268 } as const;

export type TrackKey = {
  /** Seconds into the loop. */
  t: number;
  x: number;
  y: number;
  /** How the stretch that starts here is driven. */
  ease?: "linear" | "ease-in" | "ease-out" | "ease-in-out";
};

export type Actor = {
  id: string;
  /** As the feedback names it: "The matatu from your right". */
  name: string;
  kind: "matatu" | "boda" | "walker" | "lorry" | "car";
  /** Which way it faces, in degrees (0 is heading right). */
  heading: number;
  keys: readonly TrackKey[];
  /** When it is moving in or towards the junction (seconds into the loop). */
  moving: readonly { from: number; to: number }[];
};

export const ACTORS: readonly Actor[] = [
  {
    id: "matatu",
    name: "The matatu from your right",
    kind: "matatu",
    heading: 180,
    keys: [
      { t: 0, x: 430, y: LANES.west },
      { t: 3, x: -60, y: LANES.west },
      { t: PERIOD, x: -60, y: LANES.west },
    ],
    moving: [{ from: 0, to: 2.6 }],
  },
  {
    id: "boda",
    name: "The boda boda from your left",
    kind: "boda",
    heading: 0,
    keys: [
      { t: 0, x: -30, y: LANES.east },
      { t: 2.2, x: -30, y: LANES.east },
      { t: 5, x: 400, y: LANES.east },
      { t: PERIOD, x: 400, y: LANES.east },
    ],
    moving: [{ from: 2.2, to: 4.4 }],
  },
  {
    id: "walker",
    name: "The woman crossing ahead of you",
    kind: "walker",
    heading: 0,
    keys: [
      { t: 0, x: 126, y: 98 },
      { t: 4.6, x: 126, y: 98 },
      { t: 7.6, x: 234, y: 98 },
      { t: PERIOD, x: 234, y: 98 },
    ],
    moving: [{ from: 4.6, to: 7.6 }],
  },
  {
    id: "car",
    name: "The car facing you",
    kind: "car",
    heading: 90,
    keys: [
      { t: 0, x: LANES.south, y: -40 },
      { t: 5, x: LANES.south, y: -40, ease: "ease-out" },
      { t: 7, x: LANES.south, y: 62 },
      { t: 12.4, x: LANES.south, y: 62, ease: "ease-in" },
      { t: PERIOD, x: LANES.south, y: 350 },
    ],
    moving: [
      { from: 5, to: 7 },
      { from: 12.4, to: PERIOD },
    ],
  },
  {
    id: "lorry",
    name: "The lorry from your right",
    kind: "lorry",
    heading: 180,
    keys: [
      { t: 0, x: 440, y: LANES.west },
      { t: 6, x: 440, y: LANES.west, ease: "ease-out" },
      { t: 8, x: 262, y: LANES.west },
      { t: 12.8, x: 262, y: LANES.west, ease: "ease-in" },
      { t: PERIOD, x: -70, y: LANES.west },
    ],
    moving: [
      { from: 6, to: 8 },
      { from: 12.8, to: PERIOD },
    ],
  },
];

/** A breath after the last one stops, and before the first one moves off. */
const MARGIN = 0.15;

/** Who is still moving in or towards the junction at this moment. */
export function stillMoving(seconds: number): Actor[] {
  const t = ((seconds % PERIOD) + PERIOD) % PERIOD;
  return ACTORS.filter((a) =>
    a.moving.some((m) => t >= m.from - MARGIN && t < m.to + MARGIN),
  );
}

/** The handbook's test: go only when everyone else has stopped. */
export function safeToGo(seconds: number): boolean {
  return stillMoving(seconds).length === 0;
}

/**
 * A press of Go at `seconds` into the loop's own animation: safe now, or a
 * reaction time ago (`reaction.ts`). `moving` names only who was moving at
 * the moment judged.
 */
export function judgeGo(seconds: number) {
  const judged = judgedAt(seconds, safeToGo);
  return {
    at: judged.at,
    safe: judged.good,
    moving: judged.good ? [] : stillMoving(seconds),
  };
}

/** The middle of the longest stretch when everyone has stopped. */
export function goodMoment(): number {
  let best = { from: 0, length: 0 };
  let from: number | null = null;
  for (let t = 0; t <= PERIOD + 0.001; t += 0.05) {
    const safe = t < PERIOD && safeToGo(t);
    if (safe && from === null) from = t;
    if (!safe && from !== null) {
      if (t - from > best.length) best = { from, length: t - from };
      from = null;
    }
  }
  return best.from + best.length / 2;
}
