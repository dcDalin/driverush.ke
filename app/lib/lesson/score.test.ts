import { describe, expect, it } from "vitest";

import type { BlockInfo } from "./block-types";
import {
  estimateScore,
  itemsScore,
  lessonScore,
  lessonStars,
  pickScore,
  trueFalseScore,
  typeInScore,
} from "./score";

const block = (id: string, weight: number, scored = true): BlockInfo => ({
  id,
  type: scored ? "Choice" : "Read",
  scored,
  weight,
  hash: id,
  skills: [],
});

describe("block scores", () => {
  it("steps a pick-one question down by an equal share a miss", () => {
    expect([0, 1, 2, 3, 4].map((m) => pickScore(4, m))).toEqual([
      100, 75, 50, 25, 0,
    ]);
    expect(pickScore(3, 1)).toBe(67);
  });

  it("scores true or false 100, then 50, then 0", () => {
    expect([0, 1, 2].map(trueFalseScore)).toEqual([100, 50, 0]);
  });

  it("takes one item's share for each sorting mistake, never below 0", () => {
    expect(itemsScore(5, 0)).toBe(100);
    expect(itemsScore(5, 2)).toBe(60);
    expect(itemsScore(5, 9)).toBe(0);
  });
});

describe("the newer blocks' scores", () => {
  it("scores a swipe or a match one item's share a mistake", () => {
    // Six cards, one swiped the wrong way first; four pairs, two wrong taps.
    expect(itemsScore(6, 1)).toBe(83);
    expect(itemsScore(4, 2)).toBe(50);
  });

  it("takes 25 off a typed answer for each miss, never below 0", () => {
    expect([0, 1, 2, 3, 4, 5].map(typeInScore)).toEqual([
      100, 75, 50, 25, 0, 0,
    ]);
  });

  it("gives an estimate full marks inside the tolerance, then less to 0 at three times it", () => {
    expect(estimateScore(23, 23, 3)).toBe(100);
    expect(estimateScore(26, 23, 3)).toBe(100);
    expect(estimateScore(20, 23, 3)).toBe(100);
    expect(estimateScore(29, 23, 3)).toBe(50);
    expect(estimateScore(17, 23, 3)).toBe(50);
    expect(estimateScore(32, 23, 3)).toBe(0);
    expect(estimateScore(80, 23, 3)).toBe(0);
    expect(estimateScore(27.5, 23, 3)).toBe(75);
  });

  it("wants an exact estimate when there is no tolerance", () => {
    expect(estimateScore(4, 4, 0)).toBe(100);
    expect(estimateScore(5, 4, 0)).toBe(0);
  });
});

describe("lesson scores", () => {
  const blocks = [block("read", 1, false), block("a", 3), block("b", 1)];

  it("weights scored blocks and ignores reading", () => {
    expect(lessonScore(blocks, { a: { score: 100 }, b: { score: 0 } })).toBe(
      75,
    );
  });

  it("counts a block never answered as 0", () => {
    expect(lessonScore(blocks, { a: { score: 100 } })).toBe(75);
  });

  it("gives 3 stars at 90, 2 at 70, else 1", () => {
    expect(lessonStars(blocks, { a: { score: 100 }, b: { score: 100 } })).toBe(
      3,
    );
    expect(lessonStars(blocks, { a: { score: 100 }, b: { score: 0 } })).toBe(2);
    expect(lessonStars(blocks, { a: { score: 0 }, b: { score: 100 } })).toBe(1);
  });

  it("is full marks for a lesson with nothing scored", () => {
    expect(lessonScore([block("r", 1, false)], {})).toBe(100);
  });
});
