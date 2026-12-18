import { describe, expect, it } from "vitest";

import { freshness, STALE_MS } from "./fresh-list";

describe("freshness", () => {
  const now = 1_000_000_000;

  it("leaves a young page alone", () => {
    expect(freshness(now - 1000, null, now)).toBe("fresh");
    expect(freshness(null, null, now)).toBe("fresh");
  });

  it("takes the phone's young answer for an old page (a prerendered one)", () => {
    expect(freshness(now - 5 * STALE_MS, now - 60_000, now)).toBe("kept");
  });

  it("asks when the phone's answer is old too, or older than the page", () => {
    expect(freshness(now - 5 * STALE_MS, now - 2 * STALE_MS, now)).toBe("ask");
    expect(freshness(now - 5 * STALE_MS, null, now)).toBe("ask");
    expect(freshness(now - STALE_MS, now - STALE_MS - 1, now)).toBe("ask");
  });
});
