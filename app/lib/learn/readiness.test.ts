import { describe, expect, it } from "vitest";

import { COURSE_LEVELS, type CourseProgress } from "~/lib/board/curriculum";

import { testReadiness } from "./readiness";

const empty: CourseProgress = { learned: [], bestStars: {} };

/** Every board level done, driving levels on three stars. */
function fullBoard(mock?: CourseProgress["mockBest"]): CourseProgress {
  const learned: string[] = [];
  const bestStars: Record<string, number> = {};
  for (const level of COURSE_LEVELS) {
    if (level.kind === "drive") bestStars[level.challenge] = 3;
    else if (level.kind === "watch") learned.push(level.demo);
    else learned.push(`lv:${level.id}`);
  }
  return { learned, bestStars, mockBest: mock };
}

const passedMock = { clean: 5, total: 5, day: "2026-12-01" };

describe("readiness for the NTSA test", () => {
  it("is nothing at the start, with the board to work on first", () => {
    const r = testReadiness({
      board: empty,
      signs: { known: 0, total: 83 },
      theory: 0,
    });
    expect(r.overall).toBe(0);
    expect(r.stage).toBe("none");
    expect(r.focus).toBe("board");
    expect(r.ready).toBe(false);
    expect(r.mock).toBeNull();
  });

  it("weighs the board double", () => {
    const r = testReadiness({
      board: fullBoard(),
      signs: { known: 0, total: 83 },
      theory: 0,
    });
    expect(r.parts.find((p) => p.id === "board")).toEqual({
      id: "board",
      percent: 100,
      ready: true,
    });
    expect(r.overall).toBe(50);
    expect(r.stage).toBe("way");
    // Signs and theory tie at 0: signs come first in the course's order.
    expect(r.focus).toBe("signs");
  });

  it("points at the weakest part not yet ready", () => {
    const r = testReadiness({
      board: fullBoard(),
      signs: { known: 50, total: 83 },
      theory: 30,
    });
    expect(r.focus).toBe("theory");
  });

  it("asks for a passed mock test once every part is ready", () => {
    const r = testReadiness({
      board: fullBoard({ clean: 3, total: 5, day: "2026-12-01" }),
      signs: { known: 83, total: 83 },
      theory: 80,
    });
    expect(r.parts.every((p) => p.ready)).toBe(true);
    expect(r.mock).toEqual({ clean: 3, total: 5, passed: false });
    expect(r.ready).toBe(false);
    expect(r.stage).toBe("near");
    expect(r.focus).toBe("mock");
  });

  it("is ready with every part at 80 and a mock test passed", () => {
    const r = testReadiness({
      board: fullBoard(passedMock),
      signs: { known: 67, total: 83 },
      theory: 80,
    });
    expect(r.ready).toBe(true);
    expect(r.stage).toBe("ready");
    expect(r.focus).toBeNull();
  });

  it("is not ready on a passed mock test alone", () => {
    const r = testReadiness({
      board: { ...empty, mockBest: passedMock },
      signs: { known: 0, total: 83 },
      theory: 0,
    });
    expect(r.ready).toBe(false);
    expect(r.stage).toBe("started");
    expect(r.focus).toBe("board");
  });
});
