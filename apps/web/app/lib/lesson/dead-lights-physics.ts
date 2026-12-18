/**
 * The dead-lights scenes' traffic (lesson 1.3), played by the physics
 * (`sim/drive.ts`) instead of drawn by hand: everyone arrives at speed,
 * brakes to their line at a real rate, waits, and pulls away from rest;
 * a vehicle that has something in front of it (a car still crossing, a
 * lorry still turning) brakes for it a reaction time after seeing it.
 *
 * Two kinds of scene:
 *
 * - The question (`chooseRun`): what happens when everyone goes, or
 *   everyone stops first. Going plays out: someone brakes as hard as the
 *   tyres allow, or there is a crash; the flag says which.
 * - The Go task's fourteen-second loop (`goLoop`): the rules in
 *   `dead-lights.ts` (who moves when, which the press is judged on) are
 *   the timetable. Each actor arrives so as to be moving in its window and
 *   leaves its line when its window says. Physics cannot leave a line and
 *   clear a junction in a second and a half, so the departures at the end
 *   of the loop carry on into the start of the next: the run is two loops
 *   long, and the loop shows the second, with the first's departures still
 *   on their way out. The tests hold the picture to the rules: nobody is
 *   seen moving while the rules say it is safe to go.
 *
 * So that nobody leaving crosses a matatu arriving, the car facing you
 * and the lorry both turn left (the near-side turn) when they go.
 */
import type { Track } from "~/lib/lesson/sim/track";

import { JUNCTION, PERIOD, YAW, YOU, YOUR_LINE } from "./dead-lights";
import { camera } from "./iso";
import type { Actor } from "./sim/drive";
import { firstCrash, forcedStop, nearMissAt } from "./sim/judge";
import type { LiveRun, RunPlan } from "./sim/live-run";

const { width: W, height: H } = JUNCTION;

/** Lanes as paths on the flat (Kenya keeps left). Each is long: actors start off the slab. */
const NORTH = [
  { x: 160, y: 900 },
  { x: 160, y: -900 },
];
const sNorth = (y: number) => 900 - y;
const WEST = [
  { x: 3600, y: 170 },
  { x: -900, y: 170 },
];
const sWest = (x: number) => 3600 - x;
const EAST = [
  { x: -3600, y: 130 },
  { x: 900, y: 130 },
];
const sEast = (x: number) => x + 3600;
const SOUTH = [
  { x: 200, y: -3600 },
  { x: 200, y: 900 },
];
const sSouth = (y: number) => y + 3600;
/** The car facing you, turning left into the lane going right. */
const SOUTH_THEN_LEFT = [
  { x: 200, y: -3600 },
  { x: 200, y: 108 },
  { x: 224, y: 130 },
  { x: 3000, y: 130 },
];
/** The lorry from your right, turning left down the arm past you. */
const WEST_THEN_LEFT = [
  { x: 3600, y: 170 },
  { x: 230, y: 170 },
  { x: 200, y: 202 },
  { x: 200, y: 3000 },
];

/** Where each line is, as the front of a vehicle stops at it. */
const LINE = {
  /** Yours: YOUR_LINE, a few units short. */
  you: sNorth(YOUR_LINE + 3.5),
  /** The arm on your right: RIGHT + 4, as the lorry's rule stops it. */
  right: sWest(228),
  /** The arm ahead: its line at TOP - 26. */
  ahead: sSouth(82),
} as const;

/** Unrounded speeds of the rules' runs, in m/s (163 units a second is 16.5 m/s). */
const MATATU_SPEED = 16.5;
const BODA_SPEED = 15.5;
const WALKER_SPEED = 3.64;
const M = 9.9;

// ---- the question ---------------------------------------------------------------

export type ChooseOutcome = "through" | "stop";
export type ChooseSet = "busy" | "quiet";
export type ChooseCast = "you" | "matatu" | "facing";

function castFor(set: ChooseSet, outcome: ChooseOutcome | null): Actor[] {
  const go = outcome === "through";
  const still = outcome === null;
  const you: Actor = {
    id: "you",
    kind: "car",
    path: NORTH,
    from: sNorth(YOU.start),
    speed: still ? 0 : 6,
    cruise: still ? 0 : 7,
    reaction: 0.8,
    stops: go
      ? undefined
      : [{ at: LINE.you, hold: 0, until: set === "busy" ? 1.6 : 2.2 }],
  };
  if (set === "busy") {
    // Three reach the junction together.
    const matatu: Actor = {
      id: "matatu",
      kind: "matatu",
      path: WEST,
      from: sWest(318),
      speed: still ? 0 : 7,
      cruise: still ? 0 : 8,
      reaction: 0.8,
      stops: go ? undefined : [{ at: LINE.right, hold: 0, until: 2.5 }],
    };
    const facing: Actor = {
      id: "facing",
      kind: "car",
      path: SOUTH,
      from: sSouth(26),
      speed: still ? 0 : 6,
      cruise: still ? 0 : 7,
      reaction: 0.8,
      stops: go ? undefined : [{ at: LINE.ahead, hold: 0, until: 3.2 }],
    };
    return [you, matatu, facing];
  }
  // The junction that looks empty: a matatu, closer than it looked, whose
  // driver thinks the same as you when you go.
  const matatu: Actor = {
    id: "matatu",
    kind: "matatu",
    path: WEST,
    from: sWest(430),
    speed: still ? 0 : 12,
    cruise: still ? 0 : 12,
    reaction: 0.8,
    stops: go ? undefined : [{ at: LINE.right, hold: 0, until: 3.3 }],
  };
  // Nobody comes the other way: the car that would is far off the board
  // (not a roof poking over its edge).
  const facing: Actor = {
    id: "facing",
    kind: "car",
    path: SOUTH,
    from: sSouth(-600),
    cruise: 0,
  };
  return [you, matatu, facing];
}

/** How long each way of the question plays (seconds). */
export const chooseSeconds = (outcome: ChooseOutcome | null) =>
  outcome === null ? 0.5 : outcome === "stop" ? 6 : 4.2;

/**
 * One way the question plays out, judged as it plays. Going at once: a
 * crash; at the busy junction, everyone braking as hard as the tyres
 * allow (nobody gets through); at the quiet one, a near miss.
 */
export function choosePlan(
  set: ChooseSet,
  outcome: ChooseOutcome | null,
): RunPlan {
  return {
    input: {
      seconds: chooseSeconds(outcome),
      actors: castFor(set, outcome),
      watch: [
        ["you", "matatu"],
        ["facing", "matatu"],
      ],
    },
    judge: (run) => {
      if (outcome !== "through") return null;
      const crash = firstCrash(run);
      if (crash) return { text: "Crash", at: crash.t };
      const everyone = Object.keys(run.tracks);
      if (set === "busy") {
        const forced = forcedStop(run, everyone);
        if (forced) return { text: "Nobody gets through", at: forced.t };
        return run.done ? { text: "Nobody gets through", at: 0.9 } : null;
      }
      const miss = nearMissAt(run, everyone);
      return miss === null ? null : { text: "Near miss", at: miss };
    },
  };
}

// ---- the Go task's loop -----------------------------------------------------------

/** The others in one loop (`k` is which loop: their times move on by PERIOD). */
function cycle(k: number): Actor[] {
  const o = k * PERIOD;
  const tag = (id: string) => `${id}#${k}`;
  return [
    k === 0
      ? {
          // The first loop's: coming fast from your right, straight through.
          id: tag("matatu"),
          kind: "matatu",
          path: WEST,
          from: sWest(430),
          speed: MATATU_SPEED,
          cruise: MATATU_SPEED,
          reaction: 0.8,
          sees: "path",
        }
      : {
          // Every later loop's: it comes up behind the lorry as the lorry
          // arrives (6 to 8 into the loop before), waits in the queue at
          // the dead lights, and follows it off a moment after it goes:
          // moving as this loop starts.
          id: tag("matatu"),
          kind: "matatu",
          path: WEST,
          from: sWest(560),
          enters: o - PERIOD + 4.4,
          speed: 6,
          cruise: MATATU_SPEED,
          reaction: 0.8,
          sees: "path",
          // The back of the queue, just past the slab's edge (its nose at
          // x 365, the slab ends at 360): it waits there out of sight, and
          // comes into view as the queue moves.
          stops: [{ at: sWest(365), hold: 0, until: o - 0.6 }],
        },
    {
      // From your left, straight through: at the slab's edge at 2.2.
      id: tag("boda"),
      kind: "boda",
      path: EAST,
      from: sEast(-30 - BODA_SPEED * M * (k ? 3 : 2.2)),
      enters: o + 2.2 - 3,
      speed: BODA_SPEED,
      cruise: BODA_SPEED,
      reaction: 0.6,
      sees: "path",
    },
    {
      // Crossing ahead of you from 4.6 to 7.6.
      id: tag("walker"),
      kind: "walker",
      path: [
        { x: 126, y: 98 },
        { x: 234, y: 98 },
      ],
      cruise: WALKER_SPEED,
      waitFor: o + 4.6,
      // Her middle comes to rest at the far kerb, x 234.
      stops: [{ at: 108 + 6, hold: Infinity }],
    },
    {
      // The car facing you: in, stopped at its line by 7, away at 12.4.
      id: tag("car"),
      kind: "car",
      path: SOUTH_THEN_LEFT,
      from: sSouth(-385),
      enters: o,
      speed: 9,
      cruise: 9,
      reaction: 0.7,
      sees: "path",
      stops: [{ at: LINE.ahead, hold: 0, until: o + 12.4 }],
    },
    {
      // The lorry from your right: stopped at its line by 8, away at 12.4.
      id: tag("lorry"),
      kind: "lorry",
      path: WEST_THEN_LEFT,
      // Behind the matatu: it comes on as the loop starts.
      from: sWest(650),
      enters: k ? o - 0.8 : o,
      speed: 7,
      cruise: 7,
      reaction: 0.9,
      sees: "path",
      stops: [{ at: LINE.right, hold: 0, until: o + 12.4, rate: 2.4 }],
    },
  ];
}

/** Your car, still at your line, as the others see it. */
const YOU_WAITING: Actor = {
  id: "you",
  kind: "car",
  path: NORTH,
  from: sNorth(YOU.y),
  cruise: 0,
};

export const LOOP_IDS = ["matatu", "boda", "walker", "car", "lorry"] as const;
export type LoopId = (typeof LOOP_IDS)[number];

/** How far a point is outside the slab (0 on it, with room for half a vehicle). */
const offSlab = (k: { x: number; y: number }) =>
  Math.hypot(
    Math.max(0, -25 - k.x, k.x - (W + 25)),
    Math.max(0, -25 - k.y, k.y - (H + 25)),
  );

/**
 * Whether a point is in the part of the picture every screen shows: on a
 * phone the picture's two ends are cut (`phoneTrim`, about 14% each side
 * at this turn), so a matatu just coming on at the right is not in view
 * there. Only what is in view counts as seen.
 */
const IN_VIEW = (() => {
  const cam = camera(YAW);
  const xs = [
    cam.project(0, 0)[0],
    cam.project(W, 0)[0],
    cam.project(0, H)[0],
    cam.project(W, H)[0],
  ].sort((p, q) => p - q);
  const tip = Math.min(xs[1]! - xs[0]!, xs[3]! - xs[2]!);
  const cut = Math.min(0.2 * (xs[3]! - xs[0]!), tip * 0.55);
  return { from: xs[0]! + cut, to: xs[3]! - cut, cam };
})();
const inView = (k: { x: number; y: number }) => {
  const [px] = IN_VIEW.cam.project(k.x, k.y);
  return px >= IN_VIEW.from && px <= IN_VIEW.to;
};

/**
 * The Go task's traffic: three loops' over two loops' time (the third's
 * matatu is already queuing as the second ends, so the loop's seam does
 * not jump). The scene shows the second loop (`GO_LOOP_FROM` on): its own
 * actors, and where one of them is off the slab, the first loop's still on
 * its way out or the third's on its way in (`goLoopViews`).
 */
export const GO_LOOP_FROM = PERIOD;

export function goLoopPlan(): RunPlan {
  return {
    input: {
      seconds: PERIOD * 2,
      actors: [YOU_WAITING, ...cycle(0), ...cycle(1), ...cycle(2)],
    },
  };
}

/** Which loop's actor shows at sample `i`: the one on the slab, else the nearest to it. */
function sourceAt(run: LiveRun, id: LoopId, i: number): string {
  let best = `${id}#1`;
  let bestOff = Infinity;
  for (const k of [1, 0, 2]) {
    const key = run.tracks[`${id}#${k}`]?.[i];
    if (!key) continue;
    const off = offSlab(key);
    if (off < bestOff) {
      best = `${id}#${k}`;
      bestOff = off;
    }
  }
  return best;
}

/**
 * Each loop actor as the scene shows it, through one loop (0 to PERIOD):
 * live views of the run (`LiveRun.view`), filled as it plays.
 */
export function goLoopViews(
  run: LiveRun,
): Record<LoopId, { track: Track; pose: readonly number[] }> {
  const out = {} as Record<LoopId, { track: Track; pose: readonly number[] }>;
  for (const id of LOOP_IDS) {
    out[id] = run.view(`loop:${id}`, `${id}#1`, {
      key: (key, r, i) => {
        if (key.t < GO_LOOP_FROM - 1e-6) return null;
        const from = r.tracks[sourceAt(r, id, i)]?.[i] ?? key;
        return {
          ...from,
          t: Math.round((key.t - GO_LOOP_FROM) * 1000) / 1000,
        };
      },
      pose: (_pose, out, r, i) => {
        const from = r.poses[sourceAt(r, id, i)];
        if (!from) return;
        for (let n = 0; n < out.length; n += 1) {
          out[n] = from[i * out.length + n] ?? out[n]!;
        }
      },
    });
  }
  return out;
}

/** Where a loop track is at `t` (linear between its samples). */
function placeAt(track: Track, t: number) {
  const s = ((t % PERIOD) + PERIOD) % PERIOD;
  // One sample a physics step (60 a second).
  let i = Math.min(track.length - 2, Math.max(0, Math.floor(s * 60)));
  while (i > 0 && track[i]!.t > s) i -= 1;
  while (i < track.length - 2 && track[i + 1]!.t <= s) i += 1;
  const a = track[i]!;
  const b = track[i + 1] ?? a;
  const k = b.t > a.t ? Math.min(1, Math.max(0, (s - a.t) / (b.t - a.t))) : 0;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/**
 * Who the learner can SEE moving at `seconds` into the Go task's loop: on
 * the slab and in view on any screen (`inView`), and going faster than a
 * walk's shuffle, a breath either side.
 * The Go press is judged on this (`dead-lights.tsx`): the picture is the
 * rule, so the verdict names only someone moving in it.
 */
export function seenMoving(
  tracks: Readonly<Record<LoopId, Track>>,
  seconds: number,
): LoopId[] {
  const out: LoopId[] = [];
  for (const id of LOOP_IDS) {
    const track = tracks[id];
    const moving = [-0.15, 0, 0.15].some((dt) => {
      const here = placeAt(track, seconds + dt);
      const next = placeAt(track, seconds + dt + 0.1);
      const onSlab = offSlab(here) === 0 && inView(here);
      const speed = Math.hypot(next.x - here.x, next.y - here.y) / 0.1;
      return onSlab && speed > 6;
    });
    if (moving) out.push(id);
  }
  return out;
}

// ---- your own moves in the Go task ------------------------------------------------

export type YourMove = "waiting" | "wrong" | "done";

/** How long each of your moves plays (seconds). */
export const yourMoveSeconds = (move: YourMove) => (move === "done" ? 4 : 1.6);

/** Waiting; a lurch over the line and a stamp on the brakes; or away. */
export function yourMovePlan(move: YourMove): RunPlan {
  const you: Actor =
    move === "waiting"
      ? YOU_WAITING
      : move === "wrong"
        ? {
            ...YOU_WAITING,
            cruise: 4,
            stops: [{ at: LINE.you + 11, hold: Infinity, rate: 6 }],
          }
        : { ...YOU_WAITING, cruise: 10 };
  return { input: { seconds: yourMoveSeconds(move), actors: [you] } };
}
