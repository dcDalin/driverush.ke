/**
 * The overtaking scene's play (lesson 1.4), by the physics
 * (`sim/drive.ts`): your car behind a lorry doing 8 m/s, a real lane change
 * out and back (pure pursuit, a car's turning circle, its acceleration),
 * and a matatu in the oncoming lane that brakes for you a reaction time
 * after it sees you in its way. Whether that ends in a crash or a near miss
 * is what the run says.
 *
 * The picture rides with the lorry: the road and the verge scroll by under
 * still traffic (`ROAD_SPEED`, the judged speed). So the world is driven as
 * it is, and each track is then seen from the moving picture: its x less
 * the road gone by.
 *
 * The pass task (`mode="pass"`) is not played here: it is judged on its
 * own numbers (`overtake.ts`), a pass of `PASS_SECONDS` (1.5 s), which no
 * car can do from behind a lorry (a real pass takes three or four), so its
 * pass stays drawn to the judge's clock.
 */
import type { Key, Track } from "~/lib/lesson/sim/track";

import { CAR, LORRY, ROAD_SPEED } from "./overtake";
import { idm } from "./sim/brains";
import { type Actor, KIND, METRE } from "./sim/drive";
import { firstCrash, nearMissAt } from "./sim/judge";
import type { RunPlan } from "./sim/live-run";

export type OvertakeOutcome = "overtake" | "wait";

/** The lanes and the centre line, on the scene's flat. */
export const LANES = { mine: 57, theirs: 103, middle: 80 } as const;

const CAR_X = (CAR.rear + CAR.front) / 2;
const LORRY_X = (LORRY.rear + LORRY.front) / 2;
/** The lorry's speed, and so the road's under the picture (m/s). */
const LORRY_SPEED = ROAD_SPEED / METRE;

/** Along a straight path from x -2000, for a point at x. */
const along = (x: number) => x + 2000;
const straight = (y: number) => [
  { x: -2000, y },
  { x: 6000, y },
];

/** Your way: out at `out`, along the other lane, back in at `back`. */
function round(out: number, back: number) {
  return [
    { x: -2000, y: LANES.mine },
    { x: out, y: LANES.mine },
    { x: out + 80, y: LANES.theirs },
    { x: back, y: LANES.theirs },
    { x: back + 80, y: LANES.mine },
    { x: 6000, y: LANES.mine },
  ];
}

const LORRY_ACTOR: Actor = {
  id: "lorry",
  kind: "lorry",
  path: straight(LANES.mine),
  from: along(LORRY_X),
  speed: LORRY_SPEED,
  cruise: LORRY_SPEED,
  looks: false,
};

/** The matatu coming the other way: just off the picture when the play starts. */
const MATATU_ACTOR: Actor = {
  id: "matatu",
  kind: "matatu",
  path: [
    { x: 6000, y: LANES.theirs },
    { x: -2000, y: LANES.theirs },
  ],
  from: 6000 - 520,
  speed: 14,
  cruise: 14,
  reaction: 0.8,
};

const tucked = {
  id: "you",
  kind: "car" as const,
  from: along(CAR_X),
  speed: LORRY_SPEED,
  headway: 0.45,
  reaction: 0.7,
};

/**
 * A pass, committed to: it stays tucked in until `at` seconds, then puts
 * its foot down, out round the lorry, and back in once its rear is clear
 * of the lorry's nose (found by a first run with no way back).
 */
function committed(at: number): Actor {
  const gone = ROAD_SPEED * at;
  // Pure pursuit turns about a lookahead early: the way out starts that
  // much on, so it is still tucked in until `at`.
  const out = CAR_X + 15 + gone + (at > 0 ? 100 : 0);
  return {
    ...tucked,
    looks: false,
    path: round(out, clearOf(at) + 60),
    cruise: LORRY_SPEED,
    then: { t: at, cruise: LORRY_SPEED + 9 },
  };
}

/**
 * Where your car's rear is clear of the lorry's front by 12 units, having
 * put its foot down at `at` (a reaction time later): worked out from how
 * the Intelligent Driver Model pulls away on an empty road, the way back
 * in starts there. Pure pursuit aims about a lookahead ahead, so the way
 * back is laid a little past it.
 */
function clearOf(at: number): number {
  const dt = 1 / 60;
  const wanted = LORRY_SPEED + 9;
  const go = at + (tucked.reaction ?? 0.7);
  const half = (KIND.car.length / 2) * METRE;
  const lorryHalf = (KIND.lorry.length / 2) * METRE;
  let x = CAR_X;
  let v = LORRY_SPEED;
  for (let t = 0; t < 12; t += dt) {
    if (t >= go) v += idm(v, wanted, KIND.car) * dt;
    x += v * METRE * dt;
    const lorry = LORRY_X + ROAD_SPEED * (t + dt);
    // The way out and back is longer than the road it covers: a margin.
    if (t > at && x - half > lorry + lorryHalf + 12 + 20) return x;
  }
  return LORRY_X + 600;
}

/** The picture while you decide: everyone going along together. */
export type OvertakeStill = {
  seconds: number;
  tracks: { you: Track; lorry: Track; matatu: Track };
};

const still = (x: number, y: number, r: number): Track => [
  { t: 0, x, y, r },
  { t: 1, x, y, r },
];

/** A matatu well off the picture's right, going with the picture. */
export const AWAY: Track = [
  { t: 0, x: 460, y: LANES.theirs, r: 180 },
  { t: 1, x: 460, y: LANES.theirs, r: 180 },
];

/** Waiting for an answer: everything as it stands. */
export const OVERTAKE_WAITING: OvertakeStill = {
  seconds: 1,
  tracks: {
    you: still(CAR_X, LANES.mine, 0),
    lorry: still(LORRY_X, LANES.mine, 0),
    matatu: AWAY,
  },
};

/** How long an answer plays (seconds). */
export function overtakeSeconds(
  outcome: OvertakeOutcome,
  options: { broken: boolean; oncoming: boolean },
): number {
  const late = outcome === "wait" && options.broken && options.oncoming;
  return late ? 9.5 : 6.6;
}

/**
 * The run for one answer, judged as it plays: a crash; a near miss when you
 * pull out into the matatu (it comes within a metre, or brakes in an
 * emergency); over a continuous line, straight away, with nobody coming.
 */
export function overtakePlan(
  outcome: OvertakeOutcome,
  options: { broken: boolean; oncoming: boolean },
): RunPlan {
  const late = outcome === "wait" && options.broken && options.oncoming;
  const actors: Actor[] = [LORRY_ACTOR];
  const passes = outcome === "overtake";
  if (passes && options.oncoming) {
    // Out, a matatu right there: brakes, drops back in behind the lorry.
    actors.push({
      ...tucked,
      path: round(CAR_X + 15, CAR_X + 130),
      cruise: LORRY_SPEED + 6,
      then: { t: 0.6, cruise: LORRY_SPEED },
    });
  } else if (passes) {
    actors.push(committed(0));
  } else if (late) {
    // Wait: the matatu goes by, then the road is clear and you pass.
    actors.push(committed(2.2));
  } else {
    actors.push({ ...tucked, path: straight(LANES.mine), cruise: LORRY_SPEED });
  }
  const traffic = options.oncoming;
  if (traffic) actors.push(MATATU_ACTOR);
  return {
    input: {
      seconds: overtakeSeconds(outcome, options),
      actors,
      watch: [["you", "matatu"]],
    },
    judge: (run) => {
      const crash = firstCrash(run, "you");
      if (crash) return { text: "Crash", at: crash.t };
      if (passes && traffic) {
        const miss = nearMissAt(run, ["matatu"]);
        return miss === null ? null : { text: "Near miss", at: miss };
      }
      if (passes && !options.broken && run.t >= 0.4) {
        return { text: "Over a continuous line", at: 0.4 };
      }
      return null;
    },
  };
}

/**
 * A run's track as the picture shows it (the camera rides with the road):
 * each key moved back by how far the road went by.
 */
export const inPictureKey = (key: Key): Key => ({
  ...key,
  x: Math.round((key.x - ROAD_SPEED * key.t) * 100) / 100,
});
