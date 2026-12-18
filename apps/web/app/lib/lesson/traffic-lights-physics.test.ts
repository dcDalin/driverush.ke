import { describe, expect, it } from "vitest";

import { runPlan } from "../../../test/support/run-plan";
import { AMBER_AT, type AmberCall, type AmberDistance } from "./lights";
import {
  AMBER_SECONDS,
  amberRun,
  arriveRun,
  frontAtEnd,
  type LightsRun,
  LINE,
  triggerFront,
  U,
  WAITING,
  watchRun,
} from "./traffic-lights-physics";

/** A lights run played on the physics to its end. */
function play(run: LightsRun) {
  if (!run.plan) throw new Error(`${run.id} has no physics`);
  return runPlan(run.plan);
}
const amber = (distance: AmberDistance, call: AmberCall) =>
  play(amberRun(distance, call));

describe("the traffic-lights scene's physics", () => {
  it.each(["far", "close"] as const)(
    "brakes to rest at the line from %s, with nothing hit",
    async (distance) => {
      const run = await amber(distance, "brake");
      expect(run.flag).toBeNull();
      expect(run.crashes).toEqual([]);
      expect(Math.abs(frontAtEnd(run.tracks.you!) - WAITING)).toBeLessThan(
        0.6 * U,
      );
      // Never past the line.
      const most =
        Math.max(...run.tracks.you!.map((k) => k.x)) + (3.94 * U) / 2;
      expect(most).toBeLessThan(LINE + 0.6 * U);
    },
  );

  it("starts the amber at the distance the lesson states", async () => {
    for (const distance of ["far", "close", "tooClose"] as const) {
      expect((LINE - triggerFront(distance)) / U).toBeCloseTo(
        AMBER_AT[distance],
        9,
      );
      // Within a step's travel or so (a sixtieth of a second at 50 km/h,
      // and the rolling of the wheels).
      const run = await play(arriveRun(distance));
      expect(
        Math.abs(frontAtEnd(run.tracks.you!) - triggerFront(distance)),
      ).toBeLessThan(2);
    }
  });

  it.each(["far", "close"] as const)(
    "keeping going from %s meets the cross road's traffic",
    async (distance) => {
      const run = await amber(distance, "go");
      expect(run.flag).not.toBeNull();
      expect(run.tracks.matatu).toBeDefined();
      // Judged as it played: never before the light was red.
      expect(run.moment).toBeGreaterThanOrEqual(AMBER_SECONDS);
    },
  );

  it("from too close, a hard stop ends in the junction, in the matatu's way", async () => {
    const run = await amber("tooClose", "brake");
    expect(frontAtEnd(run.tracks.you!)).toBeGreaterThan(LINE + 4 * U);
    expect(run.flag).not.toBeNull();
  });

  it("from too close, going on clears the junction before the cross road's green", async () => {
    const run = await amber("tooClose", "go");
    expect(run.flag).toBeNull();
    expect(run.tracks.matatu).toBeDefined();
  });

  it("lets the cross road's matatu through in front of a car that stopped", async () => {
    const run = await amber("far", "brake");
    const matatu = run.tracks.matatu!;
    // It goes on across your road, not stopping for you.
    expect(matatu.at(-1)!.y).toBeGreaterThan(105);
    expect(run.flag).toBeNull();
  });

  it("brings the watched car to the line on amber, and away on green", async () => {
    const stopped = await play(watchRun("amber"));
    expect(Math.abs(frontAtEnd(stopped.tracks.you!) - WAITING)).toBeLessThan(
      0.6 * U,
    );
    const away = await play(watchRun("green"));
    expect(frontAtEnd(away.tracks.you!)).toBeGreaterThan(400);
  });
});
