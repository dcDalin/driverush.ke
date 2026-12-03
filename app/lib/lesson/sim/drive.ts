/**
 * The theory scenes' traffic: who is on the road, how they drive, and what
 * a run reports. The physics itself is Rapier, 3D, deterministic
 * (`engine.ts`): every vehicle is a body on four sprung wheels, so it
 * dives, squats, leans and slides; a collision is a real one. Each driver:
 *
 *  - steers along their path with pure pursuit (aim at a point a little
 *    ahead; the wheelbase and the steering lock give the turning circle);
 *  - chooses how hard to go or brake with the Intelligent Driver Model
 *    (Treiber, 2000): ease up to their speed, keep a safe gap to whatever
 *    is in front (found by rays cast ahead), stop smoothly at a line, and
 *    act on what they saw a reaction time ago;
 *  - brakes no harder than the tyres' grip allows.
 *
 * `simulate` is the one door. A learner's phone never runs the physics: a
 * scene's runs are worked out at build time (`npm run scenes:bake`) and
 * played back from `runs.ts`; Node (the bake, the tests) and the authoring
 * tools load the engine and work a run out live. Either way the same
 * inputs give the same run, the 2D track (`use-tracks.ts`) and the 3D pose
 * of every actor at 30 samples a second.
 *
 * Units: the scenes' own, on the flat (a saloon is 39 long); inside,
 * metres and seconds.
 */
import type { Track } from "~/lib/lesson/sim/track";

import { runOf } from "./runs";

/** Scene units in a metre: a 3.94 m saloon is 39 units. */
export const METRE = 9.9;

export type ActorKind =
  "car" | "matatu" | "lorry" | "boda" | "walker" | "crate";

/** Size (m), mass (kg) and how each kind drives. */
export const KIND: Record<
  ActorKind,
  {
    length: number;
    breadth: number;
    /** Roof height (m) and wheel radius (m). */
    height: number;
    wheel: number;
    mass: number;
    wheelbase: number;
    /** Comfortable acceleration and braking (m/s²). */
    accel: number;
    brake: number;
  }
> = {
  car: {
    length: 3.94,
    breadth: 1.8,
    height: 1.45,
    wheel: 0.31,
    mass: 1300,
    wheelbase: 2.6,
    accel: 2.4,
    brake: 3,
  },
  matatu: {
    length: 5,
    breadth: 2.05,
    height: 2.0,
    wheel: 0.33,
    mass: 2600,
    wheelbase: 3,
    accel: 1.7,
    brake: 2.6,
  },
  lorry: {
    length: 6.7,
    breadth: 2.3,
    height: 3.0,
    wheel: 0.5,
    mass: 8000,
    wheelbase: 4.2,
    accel: 1,
    brake: 2.2,
  },
  boda: {
    length: 2,
    breadth: 0.8,
    height: 1.15,
    wheel: 0.3,
    mass: 260,
    wheelbase: 1.35,
    accel: 3,
    brake: 3.5,
  },
  /** Something that fell on the road: it does not drive, but it can be hit. */
  crate: {
    length: 0.8,
    breadth: 0.8,
    height: 0.8,
    wheel: 0.2,
    mass: 40,
    wheelbase: 0.5,
    accel: 0,
    brake: 0,
  },
  walker: {
    length: 0.5,
    breadth: 0.5,
    height: 1.7,
    wheel: 0.1,
    mass: 70,
    wheelbase: 0.3,
    accel: 1.5,
    brake: 2,
  },
};

/** A vehicle's crash box starts this high off the road (m): its bumpers. */
export const BUMPER = 0.22;

/**
 * Where the middle of a kind's body sits above the road at rest (m): a
 * pose's height less this is how far the body rides up or down.
 */
export function restHeight(kind: ActorKind): number {
  const { height } = KIND[kind];
  const wheeled = kind !== "walker" && kind !== "crate";
  const bottom = wheeled ? BUMPER : 0;
  return bottom + Math.max(0.2, (height - bottom) / 2);
}

/** A kind's real size (m): what it hides behind it, for a sight line. */
export function kindSize(kind: ActorKind): { length: number; breadth: number } {
  const { length, breadth } = KIND[kind];
  return { length, breadth };
}

export type Stop = {
  /** Distance along the path (units) the front comes to rest at. */
  at: number;
  /** Seconds to wait there once stopped (Infinity: stays). */
  hold: number;
  /**
   * How hard it brakes for this line (m/s²): left out, a comfortable rate.
   * A driver who sees the line late leaves it late and brakes hard.
   */
  rate?: number;
  /**
   * Seconds into the run the line starts to ask for a stop (a light
   * turning amber); the driver brakes for it a reaction time later.
   * Left out: seen from the start, and planned for with no delay.
   */
  after?: number;
  /**
   * Seconds into the run it may go again, once stopped (a turn at a
   * junction, as a scene's rules say), however long it has waited.
   * Used instead of `hold`.
   */
  until?: number;
};

export type Actor = {
  id: string;
  kind: ActorKind;
  /** Points on the flat (units) the path runs through, in order. */
  path: readonly { x: number; y: number }[];
  /** How far along the path its middle starts (units). */
  from?: number;
  /** Starting and wanted speed, m/s. */
  speed?: number;
  cruise: number;
  /** Seconds before it sets off (it stands still till then). */
  waitFor?: number;
  /**
   * From `t` seconds on, it wants this speed instead (m/s): it puts its foot
   * down, or lifts off. Slowing to it, it brakes as hard as the gap to its
   * new speed asks, unless `rate` (m/s²) says how gently it eases off.
   */
  then?: { t: number; cruise: number; rate?: number };
  stops?: readonly Stop[];
  /** Brakes for what is in front of it. A driver who is not looking does not. */
  looks?: boolean;
  /**
   * Where it looks: straight past its nose (left out), or along the road it
   * is about to take (`"path"`), as a driver taking a corner does: a car
   * parked beside the corner is then not in the way.
   */
  sees?: "ahead" | "path";
  /**
   * Seconds into the run it comes onto the road (where `from` puts it, at
   * `speed`); till then it is not there for anything to hit or see. For
   * traffic that joins a scene from off the slab on a timetable.
   */
  enters?: number;
  /** Seconds between seeing and acting. */
  reaction?: number;
  /**
   * Seconds into the run it starts to look and react (a scene led in with
   * calm driving first): till then it holds its speed, and its reaction
   * time counts from here, as if the run began now.
   */
  wakes?: number;
  /** The time gap it keeps to the one in front (s); a driver tucked in close keeps less. */
  headway?: number;
  /** Tyre grip (dry tar about 0.8, wet 0.5). */
  grip?: number;
  /**
   * An emergency stop: from `t` seconds the driver brakes at exactly
   * `decel` m/s² (or the tyres' limit, if less) until stopped, whatever
   * else is going on, as a stopping-distance model assumes.
   */
  brakeAt?: { t: number; decel: number };
  /**
   * Actors with the same group never touch each other (a crate and the
   * lorry it just fell off); they still meet everyone else.
   */
  group?: number;
};

export type Crash = { t: number; a: string; b: string; speed: number };

export type SimResult = {
  tracks: Record<string, Track>;
  crashes: Crash[];
  /** The closest any two watched actors came, edge to edge (m), and when. */
  closest: { a: string; b: string; gap: number; t: number } | null;
  /** Each actor's speed at the end (m/s). */
  speeds: Record<string, number>;
  /** The hardest each actor braked (m/s², positive), and when. */
  hardest: Record<string, { brake: number; t: number }>;
  /**
   * Each actor's 3D pose, `POSE_STRIDE` numbers per sample, one sample per
   * key of its track.
   */
  poses: Record<string, number[]>;
};

/** What a run needs: the cast, how long, and which pairs to measure. */
export type SimInput = {
  actors: readonly Actor[];
  seconds: number;
  /** Pairs to measure how close they came. */
  watch?: readonly (readonly [string, string])[];
  /** Scene units per metre, for a scene drawn to its own scale. */
  metre?: number;
  /** How much bigger than life the scene draws its vehicles. */
  size?: number;
};

/**
 * Numbers per sample in a pose (`SimResult.poses`): the body's middle
 * above the road (m), the sprung body's pitch (nose up positive) and roll
 * (radians), the wheels' turn (radians), the steering (radians, positive
 * turns toward flat +y) and the brake lamps (1 lit). The heading is the
 * track's `r`.
 */
export const POSE_STRIDE = 6;

/** Runs the physics (or plays the baked run) for these inputs. */
export function simulate(input: SimInput): SimResult {
  return runOf(input);
}
