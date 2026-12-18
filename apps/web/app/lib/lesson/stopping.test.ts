import { describe, expect, it } from "vitest";

import {
  brakingDistance,
  fastestSafe,
  stoppingDistance,
  thinkingDistance,
} from "./stopping";

describe("the stopping-distance model", () => {
  it("thinks 6 m at 30 km/h, as the handbook's diagram", () => {
    expect(Math.round(thinkingDistance(30))).toBe(6);
  });

  it("is thinking plus braking", () => {
    const stop = stoppingDistance(80, "wet", "worn");
    expect(stop.total).toBeCloseTo(stop.thinking + stop.braking);
  });

  it("brakes longer on a wet road and on worn tyres, thinks the same", () => {
    expect(brakingDistance(60, "wet")).toBeGreaterThan(
      brakingDistance(60, "dry"),
    );
    expect(brakingDistance(60, "dry", "worn")).toBeGreaterThan(
      brakingDistance(60, "dry", "good"),
    );
  });

  it("grows braking faster than thinking as speed rises", () => {
    const slow = stoppingDistance(40);
    const fast = stoppingDistance(80);
    expect(fast.braking / slow.braking).toBeGreaterThan(
      fast.thinking / slow.thinking,
    );
  });

  it("makes the lesson's story true: 80 cannot stop in 30 m, a slower speed can", () => {
    expect(stoppingDistance(80).total).toBeGreaterThan(30);
    const safe = fastestSafe([30, 40, 50, 60, 70, 80], 30, "wet");
    expect(safe).not.toBeNull();
    expect(safe).toBeLessThan(80);
  });

  it("stretches only the thinking part for a slower driver", () => {
    const alert = stoppingDistance(50, "dry", "good", "alert");
    for (const state of ["drinks", "tired", "phone"] as const) {
      const slow = stoppingDistance(50, "dry", "good", state);
      expect(slow.thinking).toBeGreaterThan(alert.thinking);
      expect(slow.braking).toBeCloseTo(alert.braking);
    }
    // A 2 s glance at 50 km/h: about 28 m more before braking starts.
    expect(
      Math.round(
        stoppingDistance(50, "dry", "good", "phone").thinking - alert.thinking,
      ),
    ).toBe(28);
  });
});
