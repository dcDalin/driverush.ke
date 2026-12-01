import { describe, expect, it } from "vitest";

import { gapIsSafe, PERIOD } from "./junction-gap";

describe("the junction gap task", () => {
  const samples = Array.from({ length: 400 }, (_, i) => (i / 400) * PERIOD);

  it("has a real gap to go in, and real traffic to wait for", () => {
    const safe = samples.filter(gapIsSafe).length / samples.length;
    expect(safe).toBeGreaterThan(0.1);
    expect(safe).toBeLessThan(0.5);
  });

  it("is not safe the moment the task starts (traffic is coming)", () => {
    expect(gapIsSafe(0)).toBe(false);
    expect(gapIsSafe(0.5)).toBe(false);
  });

  it("gives at least a second's window to press Go each loop", () => {
    let longest = 0;
    let run = 0;
    for (const t of samples) {
      run = gapIsSafe(t) ? run + PERIOD / samples.length : 0;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeGreaterThan(1);
  });
});
