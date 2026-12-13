import { describe, expect, it } from "vitest";

import {
  drivePoints,
  formatPoints,
  LEADERBOARD_TABS,
  lessonPoints,
  movedUp,
  movedUpLine,
  myRankLine,
  POINTS_RULE,
  pointsWeek,
  PRACTICE_RULE,
} from "./points";

const me = {
  rank: 128,
  points: 1240,
  pointsToNext: 340,
  nextRank: 127,
  listed: true,
  entrants: 400,
};

describe("points", () => {
  it("are every 1% times 10: a drive to the whole percent, a lesson as is", () => {
    expect(drivePoints(905)).toBe(910);
    expect(drivePoints(1000)).toBe(1000);
    expect(drivePoints(904)).toBe(900);
    expect(lessonPoints(80)).toBe(800);
    expect(lessonPoints(120)).toBe(1000);
  });

  it("are explained in one line", () => {
    expect(POINTS_RULE).toBe(
      "Every 1% you score on a level or lesson is 10 points; a new best adds the difference.",
    );
    expect(POINTS_RULE).not.toMatch(/—/);
  });

  it("pin the learner's place with the gap to the next rank", () => {
    expect(myRankLine(me, "week")).toBe(
      "You're #128 this week, 340 points behind #127.",
    );
    expect(myRankLine({ ...me, pointsToNext: 1 }, "all")).toBe(
      "You're #128, 1 point behind #127.",
    );
    expect(myRankLine({ ...me, rank: 1, pointsToNext: null }, "week")).toBe(
      "You're #1 this week. Keep it.",
    );
    expect(
      myRankLine(
        { ...me, rank: null, points: 0, listed: false, pointsToNext: null },
        "week",
      ),
    ).toMatch(/No points yet this week/);
  });

  it("count minutes on the practice board", () => {
    expect(myRankLine(me, "week", "practice")).toBe(
      "You're #128 this week, 340 minutes behind #127.",
    );
    expect(myRankLine({ ...me, pointsToNext: 1 }, "all", "practice")).toBe(
      "You're #128, 1 minute behind #127.",
    );
    expect(
      myRankLine(
        { ...me, rank: null, points: 0, listed: false, pointsToNext: null },
        "week",
        "practice",
      ),
    ).toBe(
      "No practice yet this week. Name some signs or run the theory drill.",
    );
    expect(PRACTICE_RULE).not.toMatch(/—/);
    expect(LEADERBOARD_TABS.find((t) => t.value === "practice")?.board).toBe(
      "practice",
    );
  });

  it("format with thousands", () => {
    expect(formatPoints(12340)).toBe("12,340");
  });

  it("move up only within a week, to a better place", () => {
    const week = "2026-11-30";
    expect(movedUp({ week, rank: 20 }, { week, rank: 12 })).toBe(true);
    expect(movedUp({ week, rank: 12 }, { week, rank: 12 })).toBe(false);
    expect(movedUp({ week, rank: 12 }, { week, rank: 14 })).toBe(false);
    expect(movedUp({ week: "2026-11-23", rank: 20 }, { week, rank: 12 })).toBe(
      false,
    );
    expect(movedUp(null, { week, rank: 12 })).toBe(false);
    expect(movedUpLine(12)).toBe("You moved up to #12 this week");
  });

  it("start the week on Monday in Nairobi", () => {
    // Sunday 23:30 in Nairobi is still last week; Monday 00:30 is the new one.
    expect(pointsWeek(new Date("2026-12-06T20:30:00Z"))).toBe("2026-11-30");
    expect(pointsWeek(new Date("2026-12-06T21:30:00Z"))).toBe("2026-12-07");
    expect(pointsWeek(new Date("2026-12-04T09:00:00Z"))).toBe("2026-11-30");
  });
});
