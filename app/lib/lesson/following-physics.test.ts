import { describe, expect, it } from "vitest";

import { GAPS, stopsInGap } from "./following";
import {
  agrees,
  CRATE,
  crateAt,
  frontAtEnd,
  gapRun,
  PER_METRE,
  START,
} from "./following-physics";
import { stoppingDistance, type Surface } from "./stopping";

const SURFACES: Surface[] = ["wet", "dry"];

describe("the following-gap challenge's physics", () => {
  it("stops or hits exactly when the lesson's numbers say", () => {
    for (const surface of SURFACES) {
      for (const gap of GAPS) expect(agrees(gap, surface)).toBe(true);
    }
  });

  it("stops where the lesson's stopping distance says, when it stops", () => {
    for (const surface of SURFACES) {
      for (const gap of GAPS) {
        if (!stopsInGap(gap, surface)) continue;
        const want = START + stoppingDistance(80, surface).total * PER_METRE;
        // Within a metre of the model's stopping point.
        expect(Math.abs(frontAtEnd(gapRun(gap, surface)) - want)).toBeLessThan(
          PER_METRE,
        );
      }
    }
  });

  it("hits the crate and shoves it on, when the gap is too short", () => {
    const run = gapRun(1, "wet");
    expect(run.hitAt).not.toBeNull();
    const crate = run.tracks.crate;
    // Shoved on at least two metres (the crate is real size now: 0.8 m).
    expect(crate.at(-1)!.x).toBeGreaterThan(crate[0]!.x + 2 * PER_METRE);
    expect(crate[0]!.x).toBeCloseTo(crateAt(1) + CRATE / 2, 0);
  });

  it("lets the lorry drive on at its speed, untouched", () => {
    for (const gap of [1, 4]) {
      const lorry = gapRun(gap, "wet").tracks.lorry;
      const metres = (lorry.at(-1)!.x - lorry[0]!.x) / PER_METRE;
      const seconds = lorry.at(-1)!.t;
      expect(metres / seconds).toBeGreaterThan((80 / 3.6) * 0.97);
    }
  });

  it("is the same every time", () => {
    expect(gapRun(2, "wet")).toBe(gapRun(2, "wet"));
  });
});
