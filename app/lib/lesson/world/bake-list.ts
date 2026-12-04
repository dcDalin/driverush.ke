/**
 * Every run a lesson can ask for, by bucket: what `npm run scenes:bake`
 * works out and writes, one file a bucket. A scene loads its bucket
 * (`loadRuns`) before it plays, so a learner's phone never runs the
 * physics. A run asked for and not here throws `MissingRun`.
 *
 * Each bucket calls its scenes' producers exactly as the blocks do, with
 * every answer and setting a block can show.
 */
import { crossingRun } from "../crossing-physics";
import { chooseRun, goLoop, yourMove } from "../dead-lights-physics";
import { GAPS } from "../following";
import { gapRun } from "../following-physics";
import { joinedAt, type JunctionPlay, junctionRun } from "../junction-physics";
import { AMBER_AT } from "../lights";
import { overtakeRun } from "../overtake-physics";
import { STREET_SCENES } from "../street/scenes";
import {
  predictScene,
  streetRun,
  type StreetScene,
  tapRun,
} from "../street/street";
import { amberRun, arriveRun, watchRun } from "../traffic-lights-physics";

const both = [true, false] as const;

/** A street scene's bucket: its own name. */
export const streetBucket = (name: string) => `street-${name}`;

function streetScene(name: keyof typeof STREET_SCENES) {
  const scene: StreetScene = STREET_SCENES[name];
  const outcomes = [null, ...Object.keys(scene.outcomes ?? {})];
  for (const outcome of outcomes) streetRun(name, scene, outcome);
  const led = predictScene(name, scene);
  for (const outcome of outcomes) streetRun(led.name, led.scene, outcome);
  if (scene.hazard) tapRun(name, scene);
}

const JUNCTION_PLAYS: readonly JunctionPlay[] = [
  "roll",
  "stop",
  "slow",
  "join",
  "wait",
  "still",
  "lurch",
];

export const BAKE_LIST: Readonly<Record<string, () => void>> = {
  ...Object.fromEntries(
    (Object.keys(STREET_SCENES) as (keyof typeof STREET_SCENES)[]).map(
      (name) => [streetBucket(name), () => streetScene(name)],
    ),
  ),
  junction: () => {
    for (const play of JUNCTION_PLAYS) {
      for (const boda of both) {
        for (const traffic of both) junctionRun(play, { boda, traffic });
      }
    }
    joinedAt();
  },
  overtake: () => {
    for (const outcome of [null, "overtake", "wait"] as const) {
      for (const broken of both) {
        for (const oncoming of both) {
          overtakeRun(outcome, { broken, oncoming });
        }
      }
    }
  },
  crossing: () => {
    for (const outcome of [null, "stop", "through", "on"] as const) {
      crossingRun(outcome);
    }
  },
  "dead-lights": () => {
    for (const set of ["busy", "quiet"] as const) {
      for (const outcome of [null, "through", "stop"] as const) {
        chooseRun(set, outcome);
      }
    }
    goLoop();
    for (const move of ["waiting", "wrong", "done"] as const) yourMove(move);
  },
  "traffic-lights": () => {
    const distances = Object.keys(AMBER_AT) as (keyof typeof AMBER_AT)[];
    for (const d of distances) {
      arriveRun(d);
      for (const call of ["brake", "go"] as const) amberRun(d, call);
    }
    watchRun("green");
    watchRun("amber");
  },
  following: () => {
    for (const surface of ["dry", "wet"] as const) {
      for (const gap of GAPS) gapRun(gap, surface);
    }
  },
};
