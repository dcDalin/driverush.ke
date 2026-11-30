import { describe, expect, it } from "vitest";

import { ActiveTime } from "./active-time";

describe("ActiveTime", () => {
  it("counts the gaps between taps, each up to the cap", () => {
    const t = new ActiveTime(60_000);
    t.touch(0);
    t.touch(10_000);
    t.touch(20_000);
    // Left on the table for ten minutes: one minute counts.
    t.touch(620_000);
    expect(t.take()).toBe(80);
  });

  it("starts again after taking, keeping part seconds", () => {
    const t = new ActiveTime();
    t.touch(0);
    t.touch(1_500);
    expect(t.take()).toBe(1);
    // A new start: the gap from before the take does not count.
    t.touch(100_000);
    t.touch(100_400);
    expect(t.take()).toBe(0);
  });

  it("never counts backwards (a clock change)", () => {
    const t = new ActiveTime();
    t.touch(50_000);
    t.touch(10_000);
    t.touch(15_000);
    expect(t.take()).toBe(5);
  });
});
