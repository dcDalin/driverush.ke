import { describe, expect, it } from "vitest";

import { classShape } from "./class-shape";

const NOW = Date.parse("2026-12-05T12:00:00Z");
const DAY = 864e5;
const iso = (days: number) => new Date(NOW + days * DAY).toISOString();

const student = (
  over: Partial<Parameters<typeof classShape>[0][number]> = {},
): Parameters<typeof classShape>[0][number] => ({
  status: "active",
  expiresAt: iso(7),
  passEndsAt: iso(40),
  lastPractisedAt: iso(-1),
  branchId: "b1",
  summary: {
    levels: 3,
    levelsTotal: 59,
    readiness: 20,
    streakDays: 1,
    signsMastered: 0,
    totalSeconds: 600,
    stuck: false,
    ready: false,
    testDate: null,
    testResult: null,
  },
  ...over,
});

describe("the shape of the class overview, from the frame", () => {
  it("is empty with no current paid student", () => {
    expect(classShape([student({ status: "pending" })], NOW).empty).toBe(true);
    // Ended more than 30 days ago: past, not current.
    expect(
      classShape([student({ status: "ended", passEndsAt: iso(-31) })], NOW)
        .empty,
    ).toBe(true);
  });

  it("counts what the overview lists", () => {
    const shape = classShape(
      [
        student(),
        student({ branchId: "b2", lastPractisedAt: iso(-8) }),
        student({ passEndsAt: iso(3) }),
        student({
          summary: { ...student().summary!, stuck: true },
        }),
        student({
          summary: { ...student().summary!, ready: true, testDate: null },
        }),
        student({ status: "ended", passEndsAt: iso(-2) }),
      ],
      NOW,
    );
    expect(shape).toMatchObject({
      empty: false,
      enrolled: 5,
      stuck: 1,
      inactive: 1,
      alerts: 4,
      stuckLevels: 1,
      mistakes: 6,
    });
    expect(shape.branchIds.sort()).toEqual(["b1", "b2"]);
  });

  it("caps the alerts at the read's twenty", () => {
    const many = Array.from({ length: 30 }, () =>
      student({ lastPractisedAt: null }),
    );
    expect(classShape(many, NOW).alerts).toBe(20);
  });
});
