import { describe, expect, it } from "vitest";

import {
  daysToFreeze,
  FREEZE_EVERY,
  liveStreak,
  MAX_FREEZES,
  nextMilestone,
  parseStreak,
  type PracticeStreak,
  RECENT_DAYS,
  recentDays,
  recordPracticeDay,
  weekStrip,
} from "./practice-streak";

const at = (day: string) => new Date(`${day}T10:00:00`).getTime();

describe("the practice streak", () => {
  it("counts days in a row, and starts again after a gap with no freeze", () => {
    let s = recordPracticeDay(null, at("2026-12-01"));
    s = recordPracticeDay(s, at("2026-12-02"));
    expect(s.days).toBe(2);
    s = recordPracticeDay(s, at("2026-12-04"));
    expect(s.days).toBe(1);
  });

  it("earns a freeze every seven days, up to two", () => {
    let s: PracticeStreak | null = null;
    for (let d = 1; d <= FREEZE_EVERY * 3; d += 1) {
      s = recordPracticeDay(s, at(`2026-11-${String(d).padStart(2, "0")}`));
    }
    expect(s!.days).toBe(21);
    expect(s!.freezes).toBe(MAX_FREEZES);
  });

  it("spends a freeze on a missed day, and says so", () => {
    const s: PracticeStreak = {
      days: 9,
      best: 9,
      lastDay: "2026-12-01",
      freezes: 1,
    };
    expect(liveStreak(s, at("2026-12-03"))).toMatchObject({
      days: 9,
      practisedToday: false,
      frozenDays: 1,
    });
    const next = recordPracticeDay(s, at("2026-12-03"));
    expect(next).toMatchObject({ days: 10, freezes: 0, frozen: 1 });
  });

  it("is lost when more days are missed than freezes saved", () => {
    const s: PracticeStreak = {
      days: 9,
      best: 9,
      lastDay: "2026-12-01",
      freezes: 1,
    };
    expect(liveStreak(s, at("2026-12-04")).days).toBe(0);
    expect(recordPracticeDay(s, at("2026-12-04")).days).toBe(1);
  });
});

describe("the streak sheet's week", () => {
  // Friday 11 December 2026.
  const friday = at("2026-12-11");

  it("keeps the days practised and the days a freeze covered", () => {
    let s = recordPracticeDay(null, at("2026-12-07"));
    s = recordPracticeDay({ ...s, freezes: 1 }, at("2026-12-09"));
    expect(s.recent).toEqual(["2026-12-07", "2026-12-09"]);
    expect(s.frozenOn).toEqual(["2026-12-08"]);
    expect(s.days).toBe(2);
  });

  it("keeps two weeks of days, no more", () => {
    let s: PracticeStreak | null = null;
    for (let d = 1; d <= 20; d += 1) {
      s = recordPracticeDay(s, at(`2026-11-${String(d).padStart(2, "0")}`));
    }
    expect(s!.recent).toHaveLength(RECENT_DAYS);
    expect(s!.recent!.at(-1)).toBe("2026-11-20");
  });

  it("draws Monday to Sunday: done, frozen, missed, today, later", () => {
    const s: PracticeStreak = {
      days: 3,
      best: 5,
      lastDay: "2026-12-10",
      recent: ["2026-12-07", "2026-12-09", "2026-12-10"],
      frozenOn: ["2026-12-08"],
    };
    expect(weekStrip(s, friday).map((d) => d.state)).toEqual([
      "done",
      "frozen",
      "done",
      "done",
      "today",
      "later",
      "later",
    ]);
    expect(weekStrip(s, friday)[0]).toMatchObject({
      day: "2026-12-07",
      letter: "M",
    });
  });

  it("reads a streak saved before the days were kept from its length", () => {
    const s = parseStreak(
      JSON.stringify({ days: 2, best: 2, lastDay: "2026-12-10" }),
    );
    expect(recentDays(s!)).toEqual(["2026-12-09", "2026-12-10"]);
    expect(
      weekStrip(s, friday)
        .map((d) => d.state)
        .slice(0, 4),
    ).toEqual(["missed", "missed", "done", "done"]);
  });

  it("names the next streak worth reaching, and the next freeze", () => {
    expect(nextMilestone(0)).toEqual({ target: 3, left: 3, from: 0 });
    expect(nextMilestone(6)).toEqual({ target: 7, left: 1, from: 3 });
    expect(nextMilestone(30)).toBeNull();
    expect(daysToFreeze(0)).toBe(FREEZE_EVERY);
    expect(daysToFreeze(13)).toBe(1);
  });
});
