/**
 * The traffic-lights scene's traffic (lesson 1.2), played by the physics
 * (`sim/drive.ts`): your car at 50 km/h, and a matatu on the cross road
 * that has green when you have red. Brake, and your car stops at the line
 * the way a driver brakes for it, a reaction time after the light changes;
 * keep going, and the cross road's traffic meets you in the junction, and
 * what happens there (a crash, an emergency stop) is what the run says.
 *
 * The scene is drawn to its own scale (`U` units a metre, the cars drawn
 * bigger than life), and the run uses the same scale, so the distances the
 * lesson states (60 m, 30 m to the line) are true metres at 50 km/h and the
 * cars touch where they are drawn touching.
 *
 * The flat is the scene's (`traffic-lights.tsx`): your road left to right
 * at y 45 to 105 (your lane's middle y 60), the cross road x 276 to 336
 * (the matatu's lane, heading down, x 321), your stop line at x 268.
 */
import type { Track } from "~/lib/lesson/sim/track";

import {
  AMBER_AT,
  type AmberCall,
  type AmberDistance,
  APPROACH_KMH,
  canStopAtLine,
  type Signal,
} from "./lights";
import type { Actor, SimInput } from "./sim/drive";
import { firstCrash, nearMissAt } from "./sim/judge";
import type { RunPlan } from "./sim/live-run";
import { REACTION_SECONDS } from "./stopping";

/** Scene units a metre, where your car's front waits, and the stop line. */
export const U = 3.7;
export const LINE = 268;
export const WAITING = LINE - 4;
/** Your car nose to tail (a 3.94 m saloon), in the scene's units. */
const CAR_LENGTH = 3.94 * U;
/**
 * The runs drive the cars at their real size, as the 3D draws them, so a
 * collision happens where the bodies meet (they were once drawn, and
 * driven, 2.7 times life size).
 */
const SIZE = 1;

/** How long amber shows before red, and red on both roads before the cross road's green. */
export const AMBER_SECONDS = 3;
const ALL_RED_SECONDS = 1;
export const CROSS_GREEN = AMBER_SECONDS + ALL_RED_SECONDS;

const SPEED = APPROACH_KMH / 3.6;
/** Your road runs from this x; distances along it are from here. */
const ROAD_FROM = -400;
const LANE_Y = 60;

/** Along your road, for a car whose front is at `front`. */
const middleAt = (front: number) => front - CAR_LENGTH / 2 - ROAD_FROM;
const lineAt = (front: number) => front - ROAD_FROM;

const YOUR_ROAD = [
  { x: ROAD_FROM, y: LANE_Y },
  { x: 2000, y: LANE_Y },
];

/** The cross road's matatu: 36 km/h, its front over its line as its green comes. */
const MATATU_SPEED = 10;
const MATATU_LENGTH = 5 * SIZE * U;
const CROSS_ROAD = [
  { x: 321, y: -800 },
  { x: 321, y: 1200 },
];
/** Where the cross road's own stop line is (its front stops short of your road). */
const CROSS_LINE_Y = 40;

function crossMatatu(looks = true): Actor {
  // Its front reaches its line at CROSS_GREEN, at speed.
  const frontAtStart = CROSS_LINE_Y - CROSS_GREEN * MATATU_SPEED * U;
  return {
    id: "matatu",
    kind: "matatu",
    path: CROSS_ROAD,
    from: frontAtStart - MATATU_LENGTH / 2 - CROSS_ROAD[0]!.y,
    speed: MATATU_SPEED,
    cruise: MATATU_SPEED,
    reaction: 0.8,
    looks,
  };
}

/**
 * A traffic-light run: the physics' plan (null for a car standing still),
 * the light, and where your front starts.
 */
export type LightsRun = {
  /** Which run this is (the same run, the same id). */
  id: string;
  seconds: number;
  /** What the physics plays; null: your car stands still (`still`). */
  plan: RunPlan | null;
  /** Your car standing (no physics): its one place. */
  still?: Track;
  /** The light: what it shows at the start, and its change (seconds), if any. */
  signal: Signal;
  then?: { signal: Signal; at: number };
  /** Your car's front, where the run starts (for the distance shown). */
  front: number;
};

/** How much bigger than life the runs drive the cars: not at all (kept for the scene). */
export const DRAWN_SIZE = SIZE;

const input = (actors: Actor[], seconds: number): SimInput => ({
  actors,
  seconds,
  metre: U,
  size: SIZE,
  watch: [["you", "matatu"]],
});

/** Where your front is when the light turns amber. */
export const triggerFront = (distance: AmberDistance) =>
  LINE - AMBER_AT[distance] * U;

/** The car coming up at 50 km/h, from off the left, to where amber shows. */
export function arriveRun(distance: AmberDistance): LightsRun {
  // From just off the left, on a whole number of the run's steps, so the
  // last one is where the amber shows (no hop to the next run).
  const to = triggerFront(distance);
  const seconds = Math.ceil(((to + 10) / U / SPEED) * 60) / 60;
  const start = to - seconds * SPEED * U;
  return {
    id: `arrive:${distance}`,
    seconds,
    plan: {
      input: input(
        [
          {
            id: "you",
            kind: "car",
            path: YOUR_ROAD,
            from: middleAt(start),
            speed: SPEED,
            cruise: SPEED,
          },
        ],
        seconds,
      ),
    },
    signal: "green",
    then: { signal: "amber", at: seconds },
    front: to,
  };
}

/** What your call plays out to, from the moment the light turns amber. */
export function amberRun(distance: AmberDistance, call: AmberCall): LightsRun {
  const front = triggerFront(distance);
  const you: Actor = {
    id: "you",
    kind: "car",
    path: YOUR_ROAD,
    from: middleAt(front),
    speed: SPEED,
    cruise: SPEED,
    reaction: REACTION_SECONDS,
    ...(call === "brake" && !canStopAtLine(AMBER_AT[distance])
      ? // Too close to stop at the line: the hardest stop the tyres give
        // still ends in the junction, across the cross road.
        { brakeAt: { t: REACTION_SECONDS, decel: 7 } }
      : call === "brake"
        ? {
            stops: [
              {
                at: lineAt(WAITING),
                hold: Infinity,
                after: 0,
                // Far off, a gentle stop; close, a firm one.
                rate: distance === "far" ? 2.6 : 5.2,
              },
            ],
          }
        : {}),
  };
  const seconds = call === "brake" ? 7.5 : 7;
  // Gone on from too close, your car is through the junction seconds before
  // the matatu's green: its driver has nothing to brake for. (The model's
  // lead-car rule would read your car crossing 30 m ahead as one to follow,
  // and brake hard for it.)
  const clearAhead = call === "go" && !canStopAtLine(AMBER_AT[distance]);
  const risky = call === "go" || !canStopAtLine(AMBER_AT[distance]);
  return {
    id: `amber:${distance}:${call}`,
    seconds,
    plan: {
      input: input([you, crossMatatu(!clearAhead)], seconds),
      // A crash when it happens; a near miss once it is over, when you went
      // on (or could not stop) and the matatu came within a metre or had to
      // brake in an emergency.
      judge: (run) => {
        const crash = firstCrash(run);
        if (crash) return { text: "Crash", at: crash.t };
        if (!risky) return null;
        const forcedBy = call === "go" ? ["matatu", "you"] : ["matatu"];
        const miss = nearMissAt(run, forcedBy);
        return miss === null ? null : { text: "Near miss", at: miss };
      },
      // The verdict waits for the light to turn red and, where the run
      // can go wrong, for what it shows (or its end).
      moment: (run) => {
        if (run.flag) return Math.max(AMBER_SECONDS, run.flag.at);
        return (!risky && run.t >= AMBER_SECONDS) || run.done
          ? AMBER_SECONDS
          : null;
      },
    },
    signal: "amber",
    then: { signal: "red", at: AMBER_SECONDS },
    front,
  };
}

/**
 * The watch task: green lets the waiting car pull away; amber brings the
 * next one to a stop at the line.
 */
export function watchRun(signal: "green" | "amber"): LightsRun {
  if (signal === "green") {
    return {
      id: "watch:green",
      seconds: 8,
      plan: {
        input: input(
          [
            {
              id: "you",
              kind: "car",
              path: YOUR_ROAD,
              from: middleAt(WAITING),
              cruise: SPEED,
              waitFor: 0.3,
            },
          ],
          8,
        ),
      },
      signal,
      front: WAITING,
    };
  }
  const start = 40;
  return {
    id: "watch:amber",
    seconds: 7,
    plan: {
      input: input(
        [
          {
            id: "you",
            kind: "car",
            path: YOUR_ROAD,
            from: middleAt(start),
            speed: SPEED,
            cruise: SPEED,
            reaction: REACTION_SECONDS,
            stops: [{ at: lineAt(WAITING), hold: Infinity, after: 0, rate: 3 }],
          },
        ],
        7,
      ),
    },
    signal,
    front: start,
  };
}

/** Your car's front at the end of a track (for tests and the still picture). */
export function frontAtEnd(you: Track): number {
  return (you.at(-1)?.x ?? 0) + CAR_LENGTH / 2;
}

/** Your car standing still with its front at `front` (a red light, a still picture). */
export function standingRun(
  front: number,
  signal: LightsRun["signal"],
): LightsRun {
  const key = { t: 0, x: front - CAR_LENGTH / 2, y: LANE_Y, r: 0 };
  return {
    id: `stand:${front}:${signal}`,
    seconds: 1,
    plan: null,
    still: [key, { ...key, t: 1 }],
    signal,
    front,
  };
}
