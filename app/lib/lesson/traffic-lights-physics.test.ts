import { describe, expect, it } from "vitest";

import { AMBER_AT } from "./lights";
import {
  amberRun,
  arriveRun,
  frontAtEnd,
  LINE,
  triggerFront,
  U,
  WAITING,
  watchRun,
} from "./traffic-lights-physics";

describe("the traffic-lights scene's physics", () => {
  it.each(["far", "close"] as const)(
    "brakes to rest at the line from %s, with nothing hit",
    (distance) => {
      const run = amberRun(distance, "brake");
      expect(run.flag).toBeNull();
      expect(Math.abs(frontAtEnd(run) - WAITING)).toBeLessThan(0.6 * U);
      // Never past the line.
      const most = Math.max(...run.tracks.you.map((k) => k.x)) + 39.1 / 2;
      expect(most).toBeLessThan(LINE + 0.6 * U);
    },
  );

  it("starts the amber at the distance the lesson states", () => {
    for (const distance of ["far", "close"] as const) {
      expect((LINE - triggerFront(distance)) / U).toBe(AMBER_AT[distance]);
      // Within a sample's travel (a thirtieth of a second at 50 km/h).
      expect(
        Math.abs(frontAtEnd(arriveRun(distance)) - triggerFront(distance)),
      ).toBeLessThan(2);
    }
  });

  it.each(["far", "close"] as const)(
    "keeping going from %s meets the cross road's traffic",
    (distance) => {
      const run = amberRun(distance, "go");
      expect(run.flag).not.toBeNull();
      expect(run.tracks.matatu).toBeDefined();
    },
  );

  it("lets the cross road's matatu through in front of a car that stopped", () => {
    const run = amberRun("far", "brake");
    const matatu = run.tracks.matatu!;
    // It goes on across your road, not stopping for you.
    expect(matatu.at(-1)!.y).toBeGreaterThan(105);
    expect(run.flag).toBeNull();
  });

  it("brings the watched car to the line on amber, and away on green", () => {
    expect(Math.abs(frontAtEnd(watchRun("amber")) - WAITING)).toBeLessThan(
      0.6 * U,
    );
    expect(frontAtEnd(watchRun("green"))).toBeGreaterThan(400);
  });
});
