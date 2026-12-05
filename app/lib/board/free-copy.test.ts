import { describe, expect, it } from "vitest";

import { freeLabel, freeLine } from "./free-copy";

describe("what the site says about price", () => {
  it("names the free units, and never promises every level", () => {
    expect(freeLabel()).toBe("First 2 units free");
    expect(freeLine()).toBe("First 2 units free. A free account to start.");
    expect(freeLine()).not.toMatch(/every level/i);
  });
});
