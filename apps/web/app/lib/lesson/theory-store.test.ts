import { beforeEach, describe, expect, it } from "vitest";

import { noteMistake, useTheoryStore } from "./theory-store";

describe("a road test's record", () => {
  beforeEach(() => useTheoryStore.setState({ roadTests: {} }));

  it("keeps the best, counts tries, and keeps the first pass", () => {
    const { finishRoadTest } = useTheoryStore.getState();
    finishRoadTest("ch", 5, 10, false, 1000);
    expect(useTheoryStore.getState().roadTests.ch).toEqual({
      best: 50,
      tries: 1,
      lastAt: 1000,
    });
    finishRoadTest("ch", 9, 10, true, 2000);
    finishRoadTest("ch", 7, 10, false, 3000);
    expect(useTheoryStore.getState().roadTests.ch).toEqual({
      best: 90,
      tries: 3,
      lastAt: 3000,
      passedAt: 2000,
    });
  });
});

describe("a mistake fixed once, then missed again", () => {
  it("goes back to be put right", () => {
    const day1 = Date.UTC(2026, 11, 1, 9);
    const day2 = Date.UTC(2026, 11, 2, 9);
    let m = noteMistake({}, "l/b", "missed", day1);
    m = noteMistake(m, "l/b", "knew", day1 + 1000);
    expect(m["l/b"]!.right.length).toBe(1);
    m = noteMistake(m, "l/b", "missed", day2);
    expect(m["l/b"]!.right).toEqual([]);
    expect(m["l/b"]!.cleared).toBeUndefined();
  });
});
