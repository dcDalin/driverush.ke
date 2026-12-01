import { beforeEach, describe, expect, it } from "vitest";

import { useTheoryStore } from "./theory-store";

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
