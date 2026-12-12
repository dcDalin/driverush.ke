import { describe, expect, it } from "vitest";

import { SIGN_PAGES } from "~/lib/road-sign-pages";

import {
  heardAs,
  nextRound,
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
