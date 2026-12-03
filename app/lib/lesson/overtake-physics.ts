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
import type { Key, Track } from "~/components/lesson/custom/use-tracks";

import { CAR, LORRY, ROAD_SPEED } from "./overtake";
import { type Actor, METRE, simulate } from "./sim/drive";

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
  const pass = (back: number): Actor => ({
    ...tucked,
    looks: false,
    path: round(out, back),
    cruise: LORRY_SPEED,
    then: { t: at, cruise: LORRY_SPEED + 9 },
  });
  const first = simulate({
    seconds: 8,
    actors: [LORRY_ACTOR, pass(1e5)],
  });
  const you = first.tracks.you!;
  const lorry = first.tracks.lorry!;
  const half = (3.94 / 2) * METRE;
  const clear = you.find(
    (k, i) =>
      k.t > at && k.x - half > (lorry[i]?.x ?? 0) + (6.7 / 2) * METRE + 12,
  );
  // Pure pursuit aims about a lookahead ahead: start the way back there.
  const back = (clear?.x ?? LORRY_X + 600) + 60;
  return pass(back);
}

/** Seen from the picture, which moves with the road. */
function inPicture(track: Track): Track {
  return track.map((key): Key => ({
    ...key,
    x: Math.round((key.x - ROAD_SPEED * key.t) * 100) / 100,
  }));
}

export type OvertakeRun = {
  seconds: number;
  tracks: { you: Track; lorry: Track; matatu: Track };
  flag: { text: string; at: number } | null;
  /** The physics' 3D pose for each track's keys (`SimResult.poses`), where it drove. */
  poses: {
    you?: readonly number[];
    lorry?: readonly number[];
    matatu?: readonly number[];
  };
};

const still = (x: number, y: number, r: number): Track => [
  { t: 0, x, y, r },
  { t: 1, x, y, r },
];

/** A matatu well off the picture's right, going with the picture. */
const AWAY: Track = [
  { t: 0, x: 460, y: LANES.theirs, r: 180 },
  { t: 1, x: 460, y: LANES.theirs, r: 180 },
];

const runs = new Map<string, OvertakeRun>();

/** The run for one answer (worked out once, then remembered). */
export function overtakeRun(
  outcome: OvertakeOutcome | null,
  options: { broken: boolean; oncoming: boolean },
): OvertakeRun {
  const key = `${outcome}:${options.broken}:${options.oncoming}`;
  const known = runs.get(key);
  if (known) return known;
  if (!outcome) {
    // Waiting for an answer: everything as it stands.
    const run: OvertakeRun = {
      seconds: 1,
      tracks: {
        you: still(CAR_X, LANES.mine, 0),
        lorry: still(LORRY_X, LANES.mine, 0),
        matatu: AWAY,
      },
      flag: null,
      poses: {},
    };
    runs.set(key, run);
    return run;
  }
  const late = outcome === "wait" && options.broken && options.oncoming;
  const seconds = late ? 9.5 : 6.6;
  const actors: Actor[] = [LORRY_ACTOR];
  let flag: OvertakeRun["flag"] = null;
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

  const sim = simulate({ seconds, actors, watch: [["you", "matatu"]] });
  const crash = sim.crashes.find((c) => c.a === "you" || c.b === "you");
  const braked = sim.hardest.matatu;
  const close = sim.closest && sim.closest.gap < 1 ? sim.closest : null;
  if (crash) flag = { text: "Crash", at: crash.t };
  else if (passes && traffic && (close || (braked && braked.brake > 4.5))) {
    flag = {
      text: "Near miss",
      at: close?.t ?? (braked ? braked.t + 0.3 : 0.8),
    };
  } else if (passes && !options.broken) {
    flag = { text: "Over a continuous line", at: 0.4 };
  }
  const run: OvertakeRun = {
    seconds,
    tracks: {
      you: inPicture(sim.tracks.you!),
      lorry: inPicture(sim.tracks.lorry!),
      matatu: traffic ? inPicture(sim.tracks.matatu!) : AWAY,
    },
    flag,
    poses: {
      you: sim.poses.you,
      lorry: sim.poses.lorry,
      matatu: traffic ? sim.poses.matatu : undefined,
    },
  };
  runs.set(key, run);
  return run;
}
