import { describe, expect, it } from "vitest";

import {
  FREEZE_EVERY,
  liveStreak,
  MAX_FREEZES,
  type PracticeStreak,
  recordPracticeDay,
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
