import { describe, expect, it } from "vitest";

import { kenyaDay as dailyKenyaDay } from "~/lib/daily-drive";

import {
  addRound,
  FREE_SIGN_ROUNDS,
  kenyaDay,
  mergeRounds,
  nextRoundsAt,
  roundsLeft,
  roundsToday,
} from "./limits";

/** 23:59 in Nairobi on 7 December is 20:59 UTC. */
const BEFORE_MIDNIGHT = Date.parse("2026-12-07T20:59:00Z");
/** 00:01 in Nairobi on 8 December is 21:01 UTC on the 7th. */
const AFTER_MIDNIGHT = Date.parse("2026-12-07T21:01:00Z");

describe("the sign trainers' daily rounds", () => {
  it("counts the day as Kenya's, as today's drive does", () => {
    expect(kenyaDay(BEFORE_MIDNIGHT)).toBe("2026-12-07");
    expect(kenyaDay(AFTER_MIDNIGHT)).toBe("2026-12-08");
    for (const at of [BEFORE_MIDNIGHT, AFTER_MIDNIGHT, Date.now()])
      expect(kenyaDay(at)).toBe(dailyKenyaDay(at));
  });

  it("allows 3 rounds a day without a pass", () => {
    let rounds: unknown;
    for (let i = 0; i < FREE_SIGN_ROUNDS; i += 1) {
      expect(roundsLeft(roundsToday(rounds, BEFORE_MIDNIGHT), false)).toBe(
        FREE_SIGN_ROUNDS - i,
      );
      rounds = addRound(rounds, BEFORE_MIDNIGHT);
    }
    expect(roundsToday(rounds, BEFORE_MIDNIGHT)).toBe(3);
    expect(roundsLeft(3, false)).toBe(0);
  });

  it("gives 3 more after midnight in Nairobi, whatever the phone's zone", () => {
    const full = { day: kenyaDay(BEFORE_MIDNIGHT), count: 3 };
    expect(roundsToday(full, BEFORE_MIDNIGHT)).toBe(3);
    expect(roundsToday(full, AFTER_MIDNIGHT)).toBe(0);
    expect(addRound(full, AFTER_MIDNIGHT)).toEqual({
      day: "2026-12-08",
      count: 1,
    });
    expect(nextRoundsAt(BEFORE_MIDNIGHT)).toBe(
      Date.parse("2026-12-07T21:00:00Z"),
    );
  });

  it("never limits a pass", () => {
    expect(roundsLeft(99, true)).toBe(Number.POSITIVE_INFINITY);
  });

  it("reads nothing odd as rounds", () => {
    expect(roundsToday(undefined)).toBe(0);
    expect(roundsToday({ day: 3, count: "x" })).toBe(0);
  });

  it("merges two phones' counts the same in either order", () => {
    const a = { day: "2026-12-07", count: 2 };
    const b = { day: "2026-12-07", count: 3 };
    const c = { day: "2026-12-08", count: 1 };
    expect(mergeRounds(a, b)).toEqual(b);
    expect(mergeRounds(b, a)).toEqual(b);
    expect(mergeRounds(a, c)).toEqual(c);
    expect(mergeRounds(c, a)).toEqual(c);
    expect(mergeRounds(b, b)).toEqual(b);
    expect(mergeRounds(undefined, a)).toEqual(a);
    expect(mergeRounds(undefined, undefined)).toBeUndefined();
  });
});
