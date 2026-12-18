import { describe, expect, it } from "vitest";

import { hoursSaid, liveHours, weeklyHoursAt } from "./allowance";

const START = {
  spendShare: 0.5,
  learnerHourKes: 1.5,
  maxLearners: 200,
  minWeeklyClassHours: 1,
};

describe("the weekly hours formula (economics.md's worked examples)", () => {
  it("gives 60 students on KES 700 five hours", () => {
    const h = liveHours((60 * 70) / 4.345, 60, START);
    expect(h.classHoursShown).toBe(5);
    expect(h.seats).toBe(60);
  });

  it("caps the class at 200 seats", () => {
    const h = liveHours((350 * 100) / 4.345, 350, START);
    expect(h.seats).toBe(200);
    expect(h.classHoursShown).toBe(13);
  });

  it("gives at least the minimum once there is live money", () => {
    expect(liveHours(10, 60, START)).toMatchObject({
      classHoursShown: 1,
      learnerHours: 60,
    });
    expect(liveHours(0, 60, START).classHoursShown).toBe(0);
    expect(liveHours(500, 0, START).classHoursShown).toBe(0);
  });

  it("matches the short form, P ÷ 130", () => {
    expect(weeklyHoursAt(700, 10, START)).toBe(5);
    expect(weeklyHoursAt(1000, 10, START)).toBe(7.5);
    expect(weeklyHoursAt(3000, 10, START)).toBe(23);
  });

  it("says hours plainly", () => {
    expect(hoursSaid(1)).toBe("1 hour");
    expect(hoursSaid(5)).toBe("5 hours");
    expect(hoursSaid(2.5)).toBe("2.5 hours");
  });
});
