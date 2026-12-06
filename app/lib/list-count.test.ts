import { describe, expect, it } from "vitest";

import { capCount, COUNT_CAP, countLabel } from "./list-count";

describe("capped list counts", () => {
  it("passes a count under the cap through", () => {
    expect(capCount(42)).toEqual({ total: 42, capped: false });
    expect(countLabel(capCount(1), "learner")).toBe("1 learner");
  });

  it("says over the cap when the database counted one more", () => {
    const c = capCount(COUNT_CAP + 1);
    expect(c).toEqual({ total: COUNT_CAP, capped: true });
    expect(countLabel(c, "payment")).toBe("Over 10,000 payments");
  });
});
