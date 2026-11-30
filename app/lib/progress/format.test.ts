import { describe, expect, it } from "vitest";

import { formatDuration, plural, sinceDay } from "./format";

describe("formatDuration", () => {
  it("reads as hours and minutes", () => {
    expect(formatDuration(0)).toBe("none");
    expect(formatDuration(30)).toBe("under a minute");
    expect(formatDuration(45 * 60)).toBe("45 m");
    expect(formatDuration(2 * 3600)).toBe("2 h");
    expect(formatDuration(2 * 3600 + 10 * 60)).toBe("2 h 10 m");
  });
});

describe("sinceDay", () => {
  // 2026-11-30 10:00 in Nairobi.
  const now = Date.parse("2026-11-30T07:00:00Z");
  it("counts Nairobi days", () => {
    expect(sinceDay(null, now)).toBe("never");
    expect(sinceDay("2026-11-30T05:00:00Z", now)).toBe("today");
    // 22:30 UTC on the 29th is 01:30 on the 30th in Nairobi.
    expect(sinceDay("2026-11-29T22:30:00Z", now)).toBe("today");
    expect(sinceDay("2026-11-29T12:00:00Z", now)).toBe("yesterday");
    expect(sinceDay("2026-11-25T12:00:00Z", now)).toBe("5 days ago");
  });
});

describe("plural", () => {
  it("says one or many", () => {
    expect(plural(1, "level")).toBe("1 level");
    expect(plural(3, "level")).toBe("3 levels");
    expect(plural(2, "branch", "branches")).toBe("2 branches");
  });
});
