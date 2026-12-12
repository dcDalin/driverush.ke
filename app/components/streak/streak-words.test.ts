import { describe, expect, it } from "vitest";

import { freezeLine, milestoneLine, streakLine } from "./streak-words";

const live = (o: Partial<Parameters<typeof streakLine>[0]>) => ({
  days: 0,
  practisedToday: false,
  freezes: 0,
  frozenDays: 0,
  ...o,
});

describe("the streak sheet's words", () => {
  it("says what today needs", () => {
    expect(streakLine(live({ days: 4, practisedToday: true }))).toMatch(
      /tomorrow/,
    );
    expect(streakLine(live({ days: 4 }))).toMatch(/midnight/);
    expect(streakLine(live({ days: 4, frozenDays: 1, freezes: 1 }))).toMatch(
      /freeze covers the 1 day/,
    );
    expect(streakLine(live({}))).toMatch(/starts a streak/);
  });

  it("says when the next freeze comes, or that the freezes are full", () => {
    expect(freezeLine(live({ days: 5 }))).toMatch(/2 days to the next/);
    expect(freezeLine(live({ days: 20, freezes: 2 }))).toMatch(
      /most you can hold/,
    );
  });

  it("counts the milestone from the next practice", () => {
    const seven = { target: 7, left: 1 };
    expect(milestoneLine(live({ days: 6 }), seven)).toBe("Today makes day 7");
    expect(milestoneLine(live({ days: 6, practisedToday: true }), seven)).toBe(
      "Tomorrow is day 7",
    );
    expect(milestoneLine(live({ days: 4 }), { target: 7, left: 3 })).toBe(
      "3 days to 7",
    );
  });

  it("never uses an em dash", () => {
    for (const l of [
      live({}),
      live({ days: 3 }),
      live({ days: 3, practisedToday: true }),
      live({ days: 3, frozenDays: 2, freezes: 2 }),
    ]) {
      expect(streakLine(l) + freezeLine(l)).not.toContain("—");
    }
  });
});
