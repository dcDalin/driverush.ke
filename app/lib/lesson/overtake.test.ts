import { describe, expect, it } from "vitest";

import {
  goodMoment,
  oncomingXs,
  passFault,
  PERIOD,
  roadClear,
  VIEW,
} from "./overtake";

/** Every tenth of a second of the loop, with its verdict. */
const loop = Array.from({ length: PERIOD * 10 }, (_, i) => {
  const t = i / 10;
  return { t, fault: passFault(t) };
});

describe("the overtaking task", () => {
  it("starts beside a continuous line", () => {
    expect(passFault(0)).toBe("line");
  });

  it("has a broken stretch where traffic is coming: the line is not enough", () => {
    const trap = loop.filter((m) => m.fault === "traffic");
    expect(trap.length).toBeGreaterThanOrEqual(10);
    // Whatever is coming is in the picture: the learner can see it.
    for (const m of trap) {
      expect(oncomingXs(m.t).some((x) => x > 60 && x < VIEW + 30)).toBe(true);
    }
  });

  it("has one good stretch of about two seconds, late in the loop", () => {
    const good = loop.filter((m) => m.fault === null).map((m) => m.t);
    expect(good.length).toBeGreaterThanOrEqual(18);
    expect(good.length).toBeLessThanOrEqual(30);
    // One stretch, not scattered moments.
    expect(good.at(-1)! - good[0]!).toBeCloseTo((good.length - 1) / 10, 5);
    expect(good[0]).toBeGreaterThan(6);
  });

  it("is not a good pass when the broken line is about to end", () => {
    expect(loop.some((m) => m.fault === "ends")).toBe(true);
  });

  it("shows a moment that is a good pass, with time to spare", () => {
    const t = goodMoment();
    expect(passFault(t)).toBeNull();
    expect(roadClear(t)).toBe(true);
  });

  it("keeps the road clear for the whole of a good pass", () => {
    for (const m of loop.filter((x) => x.fault === null)) {
      // Nothing reaches the car's side of the picture while it is out.
      expect(oncomingXs(m.t + 1.5).every((x) => x < 60 || x > 330)).toBe(true);
    }
  });
});
