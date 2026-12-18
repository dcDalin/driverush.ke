import { describe, expect, it } from "vitest";

import { countdownParts, countdownSpoken } from "./countdown";

const NOW = Date.parse("2026-12-08T16:00:00Z");

describe("the offer's countdown", () => {
  it("splits what is left into days, hours, minutes and seconds", () => {
    expect(countdownParts("2026-12-31T21:00:00Z", NOW)).toEqual({
      days: 23,
      hours: 5,
      minutes: 0,
      seconds: 0,
      lastDay: false,
      over: false,
    });
    expect(countdownParts("2026-12-08T17:02:03Z", NOW)).toMatchObject({
      days: 0,
      hours: 1,
      minutes: 2,
      seconds: 3,
      lastDay: true,
    });
  });

  it("stops at zero once the offer has ended", () => {
    expect(countdownParts("2026-12-08T15:00:00Z", NOW)).toMatchObject({
      days: 0,
      seconds: 0,
      over: true,
    });
  });

  it("says it in words for a screen reader", () => {
    expect(countdownSpoken(countdownParts("2026-12-31T21:12:00Z", NOW))).toBe(
      "23 days, 5 hours and 12 minutes",
    );
    expect(countdownSpoken(countdownParts("2026-12-08T17:00:00Z", NOW))).toBe(
      "1 hour",
    );
    expect(countdownSpoken(countdownParts("2026-12-08T16:00:30Z", NOW))).toBe(
      "less than a minute",
    );
  });
});
