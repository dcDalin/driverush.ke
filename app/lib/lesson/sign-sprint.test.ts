import { describe, expect, it } from "vitest";

import { SIGN_PAGES } from "~/lib/road-sign-pages";

import {
  heardAs,
  nextRound,
  sprintClock,
  sprintMultiplier,
  sprintPool,
  TILES,
} from "./sign-sprint";

describe("the sign sprint", () => {
  it("lights the flame at three in a row, hotter at six", () => {
    expect([0, 1, 2, 3, 5, 6, 20].map(sprintMultiplier)).toEqual([
      1, 1, 1, 2, 2, 3, 3,
    ]);
  });

  it("pools the signs named and a class's, each once", () => {
    const pool = sprintPool("hospital, stop,hospital,nope", "informatory");
    const slugs = pool.map((s) => s.slug);
    expect(slugs.slice(0, 2)).toEqual(["hospital", "stop"]);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(pool.length).toBe(
      1 + SIGN_PAGES.filter((s) => s.category === "informatory").length,
    );
  });

  it("deals four different signs with the name among them, never a recent one", () => {
    const pool = sprintPool(undefined, "informatory");
    const recent = pool.slice(0, 3).map((s) => s.slug);
    for (let n = 0; n < 50; n++) {
      const round = nextRound(pool, recent, n);
      expect(round).not.toBeNull();
      if (!round) continue;
      expect(round.tiles).toHaveLength(TILES);
      expect(new Set(round.tiles.map((t) => t.slug)).size).toBe(TILES);
      // Seven route confirmatory signs: never two that sound the same.
      expect(new Set(round.tiles.map(heardAs)).size).toBe(TILES);
      expect(round.tiles).toContain(round.target);
      expect(recent).not.toContain(round.target.slug);
    }
  });

  it("every sign it can name has a voice", () => {
    const pool = sprintPool(undefined, "informatory");
    expect(pool.filter((s) => !s.audioSrc)).toEqual([]);
  });
});

describe("the sprint's clock", () => {
  it("runs down, and stops at nothing", () => {
    const clock = sprintClock(45_000, 0);
    expect(clock.left(10_000)).toBe(35_000);
    expect(clock.left(60_000)).toBe(0);
  });

  it("loses no time while paused, however long", () => {
    const clock = sprintClock(30_000, 0);
    clock.pause(5_000);
    expect(clock.paused()).toBe(true);
    expect(clock.left(20_000)).toBe(25_000);
    clock.resume(20_000);
    expect(clock.left(21_000)).toBe(24_000);
  });

  it("takes a second pause or resume as the first", () => {
    const clock = sprintClock(10_000, 0);
    clock.pause(1_000);
    clock.pause(4_000);
    clock.resume(5_000);
    clock.resume(8_000);
    expect(clock.left(6_000)).toBe(8_000);
  });
});
