import { describe, expect, it } from "vitest";

import { dayKey } from "~/lib/practice-streak";

import { lessonsFinishedOn, theoryReadiness } from "./theory-readiness";

describe("theory readiness", () => {
  it("is the share of skills at a strong box", () => {
    const skills = {
      a: { box: 4, seen: 6 },
      b: { box: 1, seen: 2 },
      c: { box: 3, seen: 4 },
    } as never;
    expect(theoryReadiness(skills, ["a", "b", "c", "d"])).toBe(50);
    expect(theoryReadiness({} as never, [])).toBe(0);
  });

  it("counts lessons first finished today", () => {
    const now = Date.now();
    const lessons = {
      x: { blocks: {}, doneAt: now },
      y: { blocks: {}, doneAt: now - 3 * 86_400_000, lastDoneAt: now },
      z: { blocks: {} },
    };
    expect(lessonsFinishedOn(lessons, dayKey(now))).toBe(1);
  });
});
