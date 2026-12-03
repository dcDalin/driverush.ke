import { describe, expect, it } from "vitest";

import { bestPercent, mapTotals, totalsLine } from "./course-map";

const item = (done: boolean, free: boolean) => ({ done, free });

describe("the course map's totals", () => {
  it("count done, free left and left for a pass", () => {
    const totals = mapTotals([
      item(true, true),
      item(true, false),
      item(false, true),
      item(false, false),
      item(false, false),
    ]);
    expect(totals).toEqual({ done: 2, freeLeft: 1, passLeft: 2, total: 5 });
    expect(totalsLine(totals, true)).toBe(
      "You've done 2 · 1 free to go · 2 more with a pass",
    );
    expect(totalsLine(totals, false)).toBe("You've done 2 · 3 to go");
  });

  it("say the free road is done", () => {
    const totals = mapTotals([item(true, true), item(false, false)]);
    expect(totalsLine(totals, true)).toBe("You've done 1 · 1 more with a pass");
  });

  it("start from nothing, and end at all", () => {
    expect(totalsLine(mapTotals([item(false, true)]), true)).toBe(
      "Nothing done yet · 1 to go",
    );
    expect(totalsLine(mapTotals([item(true, true)]), true)).toBe(
      "You've done all 1",
    );
  });
});

describe("bestPercent", () => {
  it("is the score over 10, rounded", () => {
    const saved = { bestScores: { straight: { score: 874 } } };
    expect(bestPercent(saved, "straight")).toBe(87);
    expect(bestPercent(saved, "left")).toBeNull();
    expect(bestPercent(null, "straight")).toBeNull();
  });
});
