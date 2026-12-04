/**
 * The following-gap challenge (lesson 6.3), played by the physics
 * (`sim/drive.ts`): you are a gap behind a lorry at 80 km/h when a crate
 * falls off its back and stays where it lands. You react, then brake as
 * hard as the road allows; the lorry drives on. Stop short, or hit the
 * crate: the physics plays the collision (the crate is shoved on, your
 * car slides to rest).
 *
 * The braking is the lesson's own model (`stopping.ts`: 0.75 s to react,
 * then a steady 7 m/s² dry or 4.5 wet), as an emergency stop the run
 * holds to, so where the car stops is the number the lesson states
 * (`following-physics.test.ts` holds it to that).
 *
 * The scene is drawn in 3D at real size: `PER_METRE` units a metre, the
 * vehicles as long as they really are (`KIND`), and the run uses it.
 */
import type { Track } from "~/lib/lesson/sim/track";

import { FOLLOW_KMH, gapMetres } from "./following";
import { type Actor, KIND } from "./sim/drive";
import type { RunPlan, RunSoFar } from "./sim/live-run";
import { brakingDistance, REACTION_SECONDS, type Surface } from "./stopping";

/** Road units a metre, and where your car's front starts. */
export const PER_METRE = 2.6;
export const START = 44;
/** The middle of the lane (the upper one: keep left). */
export const LANE = 45;

/** A saloon and a lorry at their real lengths (units). */
const CAR_LENGTH = KIND.car.length * PER_METRE;
const LORRY_LENGTH = KIND.lorry.length * PER_METRE;
/** The crate at its real length (units), its back edge where it lands. */
export const CRATE = KIND.crate.length * PER_METRE;
/** Road between the crate's front and the lorry's back as it falls (units). */
const TAIL_GAP = 0.4 * PER_METRE;

const SPEED = FOLLOW_KMH / 3.6;
const ROAD_FROM = -1000;
const ROAD = [
  { x: ROAD_FROM, y: LANE },
  { x: 4000, y: LANE },
];
const along = (x: number) => x - ROAD_FROM;

/** How hard the lesson's model brakes on this road (m/s²). */
const decelOf = (surface: Surface) =>
  (SPEED * SPEED) / (2 * brakingDistance(FOLLOW_KMH, surface));

/** Where the crate lands: the gap ahead of your front. */
export const crateAt = (seconds: number) =>
  START + gapMetres(seconds) * PER_METRE;

/** How long a run plays: the stop, and a beat after (seconds). */
export function gapSeconds(surface: Surface): number {
  const decel = decelOf(surface);
  return Math.ceil((REACTION_SECONDS + SPEED / decel + 0.6) * 10) / 10;
}

/** You hit the crate: when, once you have (seconds), or null. */
export function hitOf(run: RunSoFar): number | null {
  const hit = run.crashes.find(
    (c) =>
      (c.a === "you" && c.b === "crate") || (c.a === "crate" && c.b === "you"),
  );
  return hit?.t ?? null;
}

/**
 * The lesson's emergency stop behind a lorry at `gap` seconds, on a dry or
 * wet road: a crate falls off it, and you brake as hard as the road allows
 * a reaction time later. Whether you stop short is what the run shows.
 */
export function gapPlan(gap: number, surface: Surface): RunPlan {
  const crate = crateAt(gap);
  const decel = decelOf(surface);
  const actors: Actor[] = [
    {
      id: "you",
      kind: "car",
      path: ROAD,
      from: along(START - CAR_LENGTH / 2),
      speed: SPEED,
      cruise: SPEED,
      // Eyes on the lorry, then the crate: the lesson's emergency stop.
      looks: false,
      grip: surface === "wet" ? 0.5 : 0.8,
      brakeAt: { t: REACTION_SECONDS, decel },
    },
    {
      id: "lorry",
      kind: "lorry",
      path: ROAD,
      // Its back just ahead of where the crate lands; the crate came off
      // it, so the two do not collide (`group`).
      from: along(crate + CRATE + TAIL_GAP + LORRY_LENGTH / 2),
      speed: SPEED,
      cruise: SPEED,
      looks: false,
      group: 1,
    },
    {
      id: "crate",
      kind: "crate",
      path: ROAD,
      from: along(crate + CRATE / 2),
      cruise: 0,
      group: 1,
    },
  ];
  return {
    input: { actors, seconds: gapSeconds(surface), metre: PER_METRE, size: 1 },
    judge: (run) => {
      const hit = hitOf(run);
      return hit === null ? null : { text: "Hit", at: hit };
    },
    // The verdict waits for the hit, or for your car at rest.
    moment: (run) => {
      const hit = hitOf(run);
      if (hit !== null) return hit;
      const you = run.speeds.you;
      return run.t > REACTION_SECONDS && you !== undefined && you < 0.05
        ? run.t
        : run.done
          ? run.seconds
          : null;
    },
  };
}

/** How long you braked for in a run: until you stopped or hit it (seconds). */
export function brakingOf(run: RunSoFar, surface: Surface): number {
  const hit = hitOf(run);
  return hit !== null
    ? Math.max(0, hit - REACTION_SECONDS)
    : SPEED / decelOf(surface);
}

/** Your car's front at the end of a run. */
export function frontAtEnd(you: Track): number {
  return (you.at(-1)?.x ?? 0) + CAR_LENGTH / 2;
}
