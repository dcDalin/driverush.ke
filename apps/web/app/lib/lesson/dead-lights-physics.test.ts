import { beforeAll, describe, expect, it } from "vitest";

import { runPlan } from "../../../test/support/run-plan";
import { ACTORS, JUNCTION, PERIOD, safeToGo } from "./dead-lights";
import {
  type ChooseOutcome,
  choosePlan,
  type ChooseSet,
  goLoopPlan,
  goLoopViews,
  LOOP_IDS,
  type LoopId,
  yourMovePlan,
} from "./dead-lights-physics";
import type { LiveRun } from "./sim/live-run";
import type { Track } from "./sim/track";

/** The Go task's loop, played once on the physics, as the scene shows it. */
let loopRun: LiveRun;
let loop: Record<LoopId, Track>;
beforeAll(async () => {
  loopRun = await runPlan(goLoopPlan());
  const views = goLoopViews(loopRun);
  loop = Object.fromEntries(
    LOOP_IDS.map((id) => [id, views[id].track]),
  ) as Record<LoopId, Track>;
});
const goLoop = () => loop;

const chooseRun = (set: ChooseSet, outcome: ChooseOutcome | null) =>
  runPlan(choosePlan(set, outcome));

const { width: W, height: H } = JUNCTION;
/** Half of each one's length (units): its middle can be this far off and still show. */
const HALF = { matatu: 25, lorry: 34, car: 20, boda: 10, walker: 3 } as const;
const seen = (k: { x: number; y: number }, id: keyof typeof HALF = "lorry") =>
  k.x > -HALF[id] &&
  k.x < W + HALF[id] &&
  k.y > -HALF[id] &&
  k.y < H + HALF[id];

/** Whether an actor visibly moves between two samples. */
function moves(id: (typeof LOOP_IDS)[number], i: number): boolean {
  const track = goLoop()[id];
  const a = track[i]!;
  const b = track[i + 1]!;
  return (
    (seen(a, id) || seen(b, id)) && Math.hypot(b.x - a.x, b.y - a.y) > 0.05
  );
}

describe("the Go task's traffic, on the physics", () => {
  const samples = () => goLoop().matatu.length - 1;
  const at = (i: number) => (i * PERIOD) / samples();

  it("covers one loop, sample for sample", async () => {
    for (const id of LOOP_IDS) {
      const track = goLoop()[id];
      expect(track[0]!.t).toBe(0);
      expect(track.at(-1)!.t).toBeCloseTo(PERIOD, 1);
    }
  });

  it("shows nobody moving while the rules say it is safe to go", async () => {
    for (let i = 0; i < samples(); i += 1) {
      // Safe at both ends of the step, with a hair to spare.
      if (!safeToGo(at(i) - 0.05) || !safeToGo(at(i + 1) + 0.05)) continue;
      for (const id of LOOP_IDS) {
        expect(moves(id, i), `${id} at ${at(i).toFixed(2)} s`).toBe(false);
      }
    }
  });

  it("shows each one moving in the windows the rules name it in", async () => {
    for (const actor of ACTORS) {
      for (const w of actor.moving) {
        let moving = 0;
        let all = 0;
        for (let i = 0; i < samples(); i += 1) {
          if (at(i) < w.from || at(i) >= w.to) continue;
          all += 1;
          if (moves(actor.id as (typeof LOOP_IDS)[number], i)) moving += 1;
        }
        expect(moving / all, `${actor.id} ${w.from}-${w.to}`).toBeGreaterThan(
          0.25,
        );
      }
    }
  });

  it("stops each one where the rules stop it", async () => {
    const loop = goLoop();
    const still = (id: (typeof LOOP_IDS)[number]) =>
      loop[id][Math.round((9 / PERIOD) * samples())]!;
    // The car facing you at its line, the lorry at its, the woman across.
    expect(still("car").x).toBeCloseTo(200, -1);
    expect(Math.abs(still("car").y - 62)).toBeLessThan(5);
    expect(Math.abs(still("lorry").x - 262)).toBeLessThan(5);
    expect(Math.abs(still("lorry").y - 170)).toBeLessThan(2);
    expect(Math.abs(still("walker").x - 234)).toBeLessThan(4);
  });

  it("joins up where the loop starts again", async () => {
    const loop = goLoop();
    for (const id of ["matatu", "boda", "car", "lorry"] as const) {
      const first = loop[id][0]!;
      const last = loop[id].at(-1)!;
      if (!seen(first, id) && !seen(last, id)) continue;
      expect(Math.hypot(first.x - last.x, first.y - last.y), id).toBeLessThan(
        6,
      );
    }
  });

  it("has nobody hit anybody", async () => {
    expect(loopRun.crashes).toEqual([]);
  });
});

describe("the question's outcomes, on the physics", () => {
  it("ends in a crash when everyone goes at once", async () => {
    const run = await chooseRun("busy", "through");
    expect(run.flag?.text).toMatch(/Crash|Nobody gets through/);
  });

  it("lets each go in turn when everyone stops first", async () => {
    const run = await chooseRun("busy", "stop");
    expect(run.flag).toBeNull();
    // Nobody moves off their line before their turn: you at 1.6, the
    // matatu at 2.5, the car facing you at 3.2.
    // When each pulls away again after standing at its line.
    const departs = (track: Track) => {
      let stood = false;
      for (let j = 1; j < track.length; j += 1) {
        const a = track[j - 1]!;
        const b = track[j]!;
        const step = Math.hypot(b.x - a.x, b.y - a.y);
        if (step <= 0.01) stood = true;
        else if (stood && step > 0.05) return a.t;
      }
      return Infinity;
    };
    expect(departs(run.tracks.you!)).toBeGreaterThanOrEqual(1.55);
    expect(departs(run.tracks.matatu!)).toBeGreaterThanOrEqual(2.45);
    expect(departs(run.tracks.facing!)).toBeGreaterThanOrEqual(3.15);
    // And you get through: well up the road at the end.
    expect(run.tracks.you!.at(-1)!.y).toBeLessThan(60);
  });

  it("makes the junction that looked empty a crash or a near miss", async () => {
    const run = await chooseRun("quiet", "through");
    expect(run.flag?.text).toMatch(/Crash|Near miss/);
  });

  it("is calm when you stop at the quiet one", async () => {
    expect((await chooseRun("quiet", "stop")).flag).toBeNull();
  });

  it("stamps on the brakes just over your line when you go too soon", async () => {
    const track = (await runPlan(yourMovePlan("wrong"))).tracks.you!;
    const end = track.at(-1)!;
    expect(end.y).toBeLessThan(219);
    expect(end.y).toBeGreaterThan(200);
  });
});
