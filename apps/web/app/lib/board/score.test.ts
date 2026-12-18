import { BOARD_CHALLENGES } from "@workspace/board-core/challenges";
import { challengeRoute, taskParks } from "@workspace/board-core/route-demos";
import { describe, expect, it } from "vitest";

import type { BlockInfo } from "~/lib/lesson/block-types";
import { lessonStars, starsForScore } from "~/lib/lesson/score";

import {
  beats,
  bestLine,
  type BestScore,
  driveRecord,
  driveStars,
  liveStars,
  OFF_ROUTE_SCORE,
  parSeconds,
  SCORE_MAX,
  SCORE_VERSION,
  scoreFor,
  scorePercent,
} from "./score";

const clean = { faults: 0, hinted: false, seconds: 20, par: 30 };

describe("the score for a passed drive", () => {
  it("is full marks for a clean drive inside par", () => {
    expect(scoreFor(clean)).toBe(SCORE_MAX);
  });

  it("gives nothing extra for beating par", () => {
    expect(scoreFor({ ...clean, seconds: 5 })).toBe(SCORE_MAX);
  });

  it("takes 150 for each mistake and 100 for a hint", () => {
    expect(scoreFor({ ...clean, faults: 1 })).toBe(850);
    expect(scoreFor({ ...clean, faults: 2 })).toBe(700);
    expect(scoreFor({ ...clean, hinted: true })).toBe(900);
  });

  it("takes up to 400 for time over par, and no more", () => {
    expect(scoreFor({ ...clean, seconds: 45 })).toBe(800);
    expect(scoreFor({ ...clean, seconds: 60 })).toBe(600);
    expect(scoreFor({ ...clean, seconds: 600 })).toBe(600);
  });

  it("is always well above a drive that left its route", () => {
    const worst = scoreFor({ faults: 2, hinted: true, seconds: 999, par: 30 });
    expect(worst).toBe(200);
    expect(worst).toBeGreaterThan(OFF_ROUTE_SCORE);
  });
});

describe("par", () => {
  it("is worked out for every task, from its own route", () => {
    for (const challenge of BOARD_CHALLENGES) {
      const route = challengeRoute(challenge);
      expect(route, challenge.id).not.toBeNull();
      const par = parSeconds(route!, taskParks(challenge));
      // a drive at top speed all the way is quicker than par, and par is not
      // so slack that a crawl still makes it
      expect(par, challenge.id).toBeGreaterThan(route!.length / 7);
      expect(par, challenge.id).toBeLessThan(route!.length);
    }
  });
});

describe("a personal best", () => {
  const best: BestScore = {
    v: SCORE_VERSION,
    score: 850,
    ms: 30_000,
    par: 30,
    faults: 1,
    hinted: false,
  };

  it("is beaten by a higher score, or the same score driven quicker", () => {
    expect(beats(best, undefined)).toBe(true);
    expect(beats({ ...best, score: 1000 }, best)).toBe(true);
    expect(beats({ ...best, ms: 25_000 }, best)).toBe(true);
    expect(beats({ ...best, ms: 35_000 }, best)).toBe(false);
    expect(beats({ ...best, score: 700, ms: 10_000 }, best)).toBe(false);
  });

  it("from an older way of scoring is replaced", () => {
    expect(beats({ ...best, score: 100 }, { ...best, v: 0 })).toBe(true);
  });
});

describe("a drive scored like a lesson", () => {
  it("is shown as a percentage, the score over 10", () => {
    expect(scorePercent(SCORE_MAX)).toBe(100);
    expect(scorePercent(850)).toBe(85);
    expect(scorePercent(894)).toBe(89);
    expect(scorePercent(895)).toBe(90);
    expect(scorePercent(OFF_ROUTE_SCORE)).toBe(5);
    expect(scorePercent(0)).toBe(0);
  });

  it("earns stars by the lesson's rule: 3 at 90%, 2 at 70%, else 1", () => {
    const at = (percent: number) => driveStars(percent * 10, false);
    expect(at(100)).toBe(3);
    expect(at(90)).toBe(3);
    expect(at(89)).toBe(2);
    expect(at(70)).toBe(2);
    expect(at(69)).toBe(1);
    expect(at(20)).toBe(1);
  });

  it("matches a lesson's stars at every score", () => {
    const block: BlockInfo = {
      id: "only",
      type: "Choice",
      scored: true,
      weight: 1,
      hash: "h",
      skills: [],
    };
    for (let percent = 0; percent <= 100; percent += 1) {
      const lesson = lessonStars([block], { only: { score: percent } });
      expect(driveStars(percent * 10, false), String(percent)).toBe(lesson);
      expect(starsForScore(percent)).toBe(lesson);
    }
  });

  it("costs a star for one mistake, and keeps two at the small-mistake limit", () => {
    const stars = (faults: number) =>
      driveStars(scoreFor({ ...clean, faults }), false);
    expect(stars(0)).toBe(3);
    expect(stars(1)).toBe(2);
    expect(stars(2)).toBe(2);
    // slow on top: past par it can fall to one
    expect(
      driveStars(scoreFor({ ...clean, faults: 1, seconds: 45 }), false),
    ).toBe(1);
  });

  it("is two stars at most when the way was shown", () => {
    expect(driveStars(scoreFor({ ...clean, hinted: true }), true)).toBe(2);
    expect(driveStars(SCORE_MAX, true)).toBe(2);
  });

  it("shows the stars it is heading for while it is driven", () => {
    expect(liveStars(0, false)).toBe(3);
    expect(liveStars(1, false)).toBe(2);
    expect(liveStars(2, false)).toBe(2);
    expect(liveStars(0, true)).toBe(2);
  });
});

describe("the end card's line about the best", () => {
  it("says nothing more at a first pass", () => {
    expect(bestLine(920, null)).toEqual({ kind: "first" });
  });

  it("cheers a higher percentage as a new best, with the old one", () => {
    expect(bestLine(920, 780)).toEqual({ kind: "new", score: 92, was: 78 });
  });

  it("keeps the best when this drive did no better as a percentage", () => {
    expect(bestLine(900, 900)).toEqual({ kind: "kept", best: 90 });
    expect(bestLine(700, 900)).toEqual({ kind: "kept", best: 90 });
    // quicker at the same percentage is kept as the best, not cheered
    expect(bestLine(901, 899)).toEqual({ kind: "kept", best: 90 });
  });
});

describe("a done level's cover", () => {
  const best: BestScore = {
    v: SCORE_VERSION,
    score: 920,
    ms: 30_000,
    par: 30,
    faults: 0,
    hinted: false,
  };

  it("shows the best stars and %, times done and the first score", () => {
    expect(
      driveRecord(
        {
          bestStars: { left: 3 },
          bestScores: { left: best },
          firstScores: { left: { score: 780, at: 1 } },
          plays: { left: 4 },
        },
        "left",
      ),
    ).toEqual({ stars: 3, best: 92, first: 78, times: 4 });
  });

  it("from before scores were kept: done once, nothing made up", () => {
    expect(driveRecord({ bestStars: { left: 2 } }, "left")).toEqual({
      stars: 2,
      best: null,
      first: null,
      times: 1,
    });
    expect(
      driveRecord(
        { bestStars: { left: 2 }, bestScores: { left: { ...best, v: 0 } } },
        "left",
      ).best,
    ).toBeNull();
  });
});
