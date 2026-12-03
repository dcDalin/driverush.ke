/**
 * The crossing scene's play (lesson 1.5), by the physics (`sim/drive.ts`):
 * your car comes up to a zebra crossing at town speed while a child at the
 * kerb steps out, and for each answer your car does that thing, braking at
 * the rate a real car can. The child is a walker the car can hit; whether it
 * comes close, or to a crash, is what the run says.
 *
 * The flat is the scene's: a two-way road from y 40 to 130 (centre line
 * 85), your lane the upper one (Kenya keeps left, you head right), the
 * crossing's stripes from x 232 to 272 and your stop line at x 224.
 */
import type { Track } from "~/components/lesson/custom/use-tracks";

import { type Actor, METRE, simulate } from "./sim/drive";

export type CrossingOutcome = "stop" | "through" | "on";

export const CROSSING = {
  lane: 62,
  zebra: { x: 232, width: 40 },
  /** Your stop line, before the stripes. */
  line: 224,
  /** Where the child crosses: the middle of the stripes. */
  path: 252,
  kerb: 31,
  across: 139,
  /** Your car's middle at the start. */
  start: 50,
} as const;

/** Half a saloon, nose to middle (units). */
const HALF_CAR = (3.94 / 2) * METRE;
/** Town speed: 30 km/h. */
const TOWN = 8.3;

const ROAD: { x: number; y: number }[] = [
  { x: -400, y: CROSSING.lane },
  { x: 1400, y: CROSSING.lane },
];
/** Along ROAD, for a point at x. */
const along = (x: number) => x + 400;

function you(outcome: CrossingOutcome): Actor {
  const base = {
    id: "you",
    kind: "car" as const,
    path: ROAD,
    from: along(CROSSING.start),
    speed: TOWN,
    reaction: 0.7,
  };
  switch (outcome) {
    case "stop":
      // Slows in good time, stops at the line, waits till the child is
      // over, and goes (the rays keep it there while she is in front).
      return {
        ...base,
        cruise: TOWN,
        stops: [{ at: along(CROSSING.line - 1), hold: 3.6 }],
      };
    case "through":
      // Keeps going and is not looking out for anyone.
      return { ...base, cruise: TOWN, looks: false };
    case "on":
      // Sees it late: leaves the brakes to the last moment, brakes as hard
      // as the tyres allow, and stops with its nose on the stripes.
      return {
        ...base,
        cruise: TOWN,
        looks: false,
        stops: [
          { at: along(CROSSING.path + HALF_CAR - 12), hold: Infinity, rate: 7 },
        ],
      };
  }
}

/**
 * A path for the child, and a stop at its end so she stays there; `pause`
 * holds her at one of the points first (seconds).
 */
function walk(
  points: { x: number; y: number }[],
  options: {
    waitFor: number;
    pace: number;
    pause?: { at: number; hold: number };
  },
): Actor {
  let length = 0;
  let pauseAt = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(
      points[i]!.x - points[i - 1]!.x,
      points[i]!.y - points[i - 1]!.y,
    );
    if (options.pause?.at === i) pauseAt = length + 2;
  }
  return {
    id: "child",
    kind: "walker",
    path: points,
    cruise: options.pace,
    waitFor: options.waitFor,
    stops: [
      ...(options.pause ? [{ at: pauseAt, hold: options.pause.hold }] : []),
      { at: length + 6, hold: Infinity },
    ],
  };
}

const KERB = { x: CROSSING.path, y: CROSSING.kerb };
const ACROSS = { x: CROSSING.path, y: CROSSING.across };

function child(outcome: CrossingOutcome): Actor {
  switch (outcome) {
    case "stop":
      // Waits for the car to slow, then crosses at a child's quick walk.
      return walk([KERB, ACROSS], { waitFor: 0.9, pace: 2 });
    case "through":
      // Steps off the kerb well before the car gets there (in sight, not
      // behind it), stops as it sees it coming on, and jumps back.
      return walk([KERB, { x: KERB.x, y: 50 }, { x: KERB.x, y: 29 }], {
        waitFor: 0.9,
        pace: 2.6,
        pause: { at: 1, hold: 0.25 },
      });
    case "on":
      // Waits for it to stop, then walks round the bonnet.
      return walk(
        [
          KERB,
          { x: CROSSING.path + 26, y: 38 },
          { x: CROSSING.path + 26, y: 86 },
          { x: CROSSING.path, y: 106 },
          ACROSS,
        ],
        { waitFor: 2.1, pace: 2 },
      );
  }
}

export type CrossingRun = {
  seconds: number;
  tracks: { you: Track; walker: Track };
  flag: { text: string; at: number } | null;
  /** Each one's 3D pose, sample for sample (`SimResult.poses`). */
  poses?: Readonly<Record<string, readonly number[]>>;
};

const runs = new Map<CrossingOutcome | "waiting", CrossingRun>();

/** The run for one answer (worked out once, then remembered). */
export function crossingRun(outcome: CrossingOutcome | null): CrossingRun {
  const key = outcome ?? "waiting";
  const known = runs.get(key);
  if (known) return known;
  if (!outcome) {
    const run: CrossingRun = {
      seconds: 1,
      tracks: {
        you: [
          { t: 0, x: CROSSING.start, y: CROSSING.lane, r: 0 },
          { t: 1, x: CROSSING.start, y: CROSSING.lane, r: 0 },
        ],
        walker: [
          { t: 0, ...KERB, r: 90 },
          { t: 1, ...KERB, r: 90 },
        ],
      },
      flag: null,
    };
    runs.set(key, run);
    return run;
  }
  const seconds = outcome === "stop" ? 8.5 : outcome === "on" ? 8.6 : 4;
  const sim = simulate({
    seconds,
    actors: [you(outcome), child(outcome)],
    watch: [["you", "child"]],
  });
  const crash = sim.crashes[0];
  const close = sim.closest && sim.closest.gap < 1 ? sim.closest : null;
  const youTrack = sim.tracks.you!;
  // Where it came to rest, and when: for "on the crossing".
  const end = youTrack.at(-1)!;
  const rest = youTrack.find((k) => Math.abs(k.x - end.x) < 0.5);
  const run: CrossingRun = {
    seconds,
    tracks: { you: youTrack, walker: sim.tracks.child! },
    poses: sim.poses && { you: sim.poses.you!, walker: sim.poses.child! },
    flag: crash
      ? { text: "Crash", at: crash.t }
      : outcome === "on"
        ? { text: "Stopped on the crossing", at: rest?.t ?? 1.3 }
        : close
          ? { text: "Near miss", at: close.t }
          : null,
  };
  runs.set(key, run);
  return run;
}

/**
 * When an answer's moment comes (seconds): the near miss and the jump
 * back, the stop on the stripes, or the car at rest at its line. The
 * verdict waits for it, so the learner sees it happen before reading why.
 */
export function crossingMoment(outcome: CrossingOutcome): number {
  const run = crossingRun(outcome);
  if (run.flag) return run.flag.at;
  const you = run.tracks.you;
  const rest = you.find(
    (k, i) => i > 0 && k.t > 0.3 && Math.abs(k.x - you[i - 1]!.x) < 0.05,
  );
  return rest?.t ?? 1;
}
