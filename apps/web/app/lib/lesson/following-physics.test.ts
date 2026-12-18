import { describe, expect, it } from "vitest";

import { runPlan } from "../../../test/support/run-plan";
import { GAPS, stopsInGap } from "./following";
import {
  CRATE,
  crateAt,
  frontAtEnd,
  gapPlan,
  hitOf,
  PER_METRE,
  START,
} from "./following-physics";
import { stoppingDistance, type Surface } from "./stopping";

const SURFACES: Surface[] = ["wet", "dry"];

const gapRun = (gap: number, surface: Surface) =>
  runPlan(gapPlan(gap, surface));

describe("the following-gap challenge's physics", () => {
  it("stops or hits exactly when the lesson's numbers say", async () => {
    for (const surface of SURFACES) {
      for (const gap of GAPS) {
        const run = await gapRun(gap, surface);
        expect(hitOf(run) === null, `${gap} s, ${surface}`).toBe(
          stopsInGap(gap, surface),
        );
      }
    }
  });

  it("stops where the lesson's stopping distance says, when it stops", async () => {
    for (const surface of SURFACES) {
      for (const gap of GAPS) {
        if (!stopsInGap(gap, surface)) continue;
        const want = START + stoppingDistance(80, surface).total * PER_METRE;
        // Within a metre of the model's stopping point.
        const run = await gapRun(gap, surface);
        expect(Math.abs(frontAtEnd(run.tracks.you!) - want)).toBeLessThan(
          PER_METRE,
        );
      }
    }
  });

  it("hits the crate and shoves it on, when the gap is too short", async () => {
    const run = await gapRun(1, "wet");
    expect(hitOf(run)).not.toBeNull();
    expect(run.flag?.text).toBe("Hit");
    const crate = run.tracks.crate!;
    // Shoved on at least two metres (the crate is real size now: 0.8 m).
    expect(crate.at(-1)!.x).toBeGreaterThan(crate[0]!.x + 2 * PER_METRE);
    expect(crate[0]!.x).toBeCloseTo(crateAt(1) + CRATE / 2, 0);
  });

  it("lets the lorry drive on at its speed, untouched", async () => {
    for (const gap of [1, 4]) {
      const lorry = (await gapRun(gap, "wet")).tracks.lorry!;
      const metres = (lorry.at(-1)!.x - lorry[0]!.x) / PER_METRE;
      const seconds = lorry.at(-1)!.t;
      expect(metres / seconds).toBeGreaterThan((80 / 3.6) * 0.97);
    }
  });

  it("comes out the same twice on one machine, within a hair", async () => {
    const a = await gapRun(2, "wet");
    const b = await gapRun(2, "wet");
    expect(frontAtEnd(b.tracks.you!)).toBeCloseTo(frontAtEnd(a.tracks.you!), 1);
  });
});
