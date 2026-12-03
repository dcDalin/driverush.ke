import { describe, expect, it } from "vitest";

import { cprRate } from "./cpr-rhythm";
import { BEAM_METRES, fastestInBeam } from "./headlight-reach";
import { seenBy } from "./mirror-view";
import { behindAt, stopsAt, TRIANGLE_METRES } from "./triangle-lab";

describe("the mirror view", () => {
  it("shows each spot in the mirror the lesson means, and the blind spots in none", () => {
    const at = (x: number, y: number) => seenBy({ x, y });
    expect(at(110, 250)).toBe("inside");
    expect(at(172, 262)).toBe("right");
    expect(at(78, 236)).toBe("left");
    expect(at(146, 132)).toBeNull();
    expect(at(80, 130)).toBeNull();
  });
});

describe("the CPR rhythm", () => {
  const taps = (gapMs: number, n = 30) =>
    Array.from({ length: n }, (_, i) => i * gapMs);
  it("reads the rate from the gaps", () => {
    expect(cprRate(taps(545)).rate).toBe(110);
    expect(cprRate(taps(800)).rate).toBe(75);
    expect(cprRate(taps(400)).rate).toBe(150);
  });
  it("forgives one stumble", () => {
    const run = taps(545);
    run[10] = run[10]! + 300;
    expect(cprRate(run).rate).toBe(110);
  });
});

describe("headlight reach", () => {
  it("stops inside dipped beam only at town speeds", () => {
    expect(fastestInBeam("dipped")).toBe(60);
    expect(fastestInBeam("full")).toBeGreaterThanOrEqual(100);
    expect(BEAM_METRES.dipped).toBeLessThan(BEAM_METRES.full);
  });
});

describe("the triangle lab", () => {
  it("gives the car round the bend room from the law's 50 m, and not from 20", () => {
    expect(stopsAt(TRIANGLE_METRES)).toBeGreaterThan(5);
    expect(stopsAt(20)).toBeLessThan(5);
  });
  it("lays the road out behind the car, round the bend", () => {
    expect(behindAt(0).x).toBeGreaterThan(behindAt(30).x);
    expect(behindAt(80).y).toBeGreaterThan(behindAt(0).y);
  });
});
