import { describe, expect, it } from "vitest";

import {
  pickMistakes,
  pickReview,
  REVIEW_MIN,
  type ReviewBlock,
  reviewCounts,
  type ReviewState,
} from "./review";
import { noteMistake } from "./theory-store";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-10T12:00:00Z");

const q = (lesson: string, block: string, skills: string[]): ReviewBlock => ({
  lesson,
  block,
  type: "Choice",
  weight: 3,
  hash: `${lesson}-${block}`.slice(0, 12),
  skills,
});

const INDEX: ReviewBlock[] = [
  q("a", "1", ["s1"]),
  q("a", "2", ["s2"]),
  q("a", "3", ["s3"]),
  q("a", "4", ["s4"]),
  q("b", "1", ["s5"]),
  q("b", "2", ["s6"]),
  q("c", "1", ["s7"]),
];

/** A learner who has met every question, with these skill boxes. */
function met(
  boxes: Record<string, { box: number; lastAt: number }>,
): ReviewState {
  const lessons: ReviewState["lessons"] = {};
  for (const b of INDEX) {
    lessons[b.lesson] ??= { blocks: {} };
    lessons[b.lesson]!.blocks[b.block] = { score: 100, hash: b.hash };
  }
  const skills = Object.fromEntries(
    Object.entries(boxes).map(([id, v]) => [id, { ...v, seen: 1 }]),
  );
  return { lessons, skills, mistakes: {} };
}

describe("a review", () => {
  it("waits until enough questions have been met", () => {
    const state = met({});
    state.lessons = { a: { blocks: { "1": { score: 100, hash: "x" } } } };
    expect(pickReview(INDEX, state, NOW)).toEqual([]);
    expect(REVIEW_MIN).toBeGreaterThan(1);
  });

  it("never asks a question the learner has not met", () => {
    const state = met({});
    delete state.lessons.c;
    expect(pickReview(INDEX, state, NOW).some((b) => b.lesson === "c")).toBe(
      false,
    );
  });

  it("asks skills due again first, then the lowest boxes", () => {
    // s7 is due (box 1, seen 3 days ago); s1 is box 2, seen today: not due,
    // but the lowest box of the rest.
    const state = met({
      s1: { box: 2, lastAt: NOW },
      s2: { box: 4, lastAt: NOW },
      s3: { box: 4, lastAt: NOW },
      s4: { box: 4, lastAt: NOW },
      s5: { box: 4, lastAt: NOW },
      s6: { box: 4, lastAt: NOW },
      s7: { box: 1, lastAt: NOW - 3 * DAY },
    });
    const picked = pickReview(INDEX, state, NOW, 2);
    expect(picked.map((b) => `${b.lesson}/${b.block}`)).toEqual(["c/1", "a/1"]);
  });

  it("gives each lesson its share, and spreads lessons out", () => {
    // Three lessons met, ten questions: a lesson gets 4 at most (ceil 10/3).
    const picked = pickReview(INDEX, met({}), NOW);
    expect(picked.filter((b) => b.lesson === "a")).toHaveLength(4);
    expect(picked).toHaveLength(INDEX.length);
    for (let i = 1; i < picked.length; i += 1) {
      // Two from one lesson in a row only once the others have run out.
      if (picked[i]!.lesson === picked[i - 1]!.lesson) {
        expect(
          picked.slice(i).every((b) => b.lesson === picked[i]!.lesson),
        ).toBe(true);
      }
    }
  });

  it("is still a full review with one lesson done", () => {
    const state = met({});
    state.lessons = { a: state.lessons.a! };
    expect(pickReview(INDEX, state, NOW)).toHaveLength(4);
  });

  it("caps a lesson at 3 once many lessons are done", () => {
    const many: ReviewBlock[] = Array.from({ length: 6 }, (_, l) =>
      Array.from({ length: 5 }, (_, n) => q(`l${l}`, `${n}`, [`s${l}-${n}`])),
    ).flat();
    const lessons = Object.fromEntries(
      many.map((b) => [
        b.lesson,
        { blocks: {} as Record<string, { score: number; hash: string }> },
      ]),
    );
    for (const b of many)
      lessons[b.lesson]!.blocks[b.block] = { score: 100, hash: b.hash };
    const picked = pickReview(many, { lessons, skills: {}, mistakes: {} }, NOW);
    expect(picked).toHaveLength(10);
    for (let l = 0; l < 6; l += 1) {
      expect(
        picked.filter((b) => b.lesson === `l${l}`).length,
      ).toBeLessThanOrEqual(3);
    }
  });
});

describe("mistakes", () => {
  it("lists what is not put right yet, oldest first, and only what still exists", () => {
    let mistakes = noteMistake({}, "b/2", "missed", NOW - 2 * DAY);
    mistakes = noteMistake(mistakes, "a/1", "missed", NOW - DAY);
    mistakes = noteMistake(mistakes, "gone/9", "missed", NOW - 3 * DAY);
    expect(
      pickMistakes(INDEX, { mistakes }).map((b) => `${b.lesson}/${b.block}`),
    ).toEqual(["b/2", "a/1"]);
  });

  it("goes once right first time on two different days, not twice in one", () => {
    let m = noteMistake({}, "a/1", "missed", NOW);
    m = noteMistake(m, "a/1", "knew", NOW + 1000);
    m = noteMistake(m, "a/1", "knew", NOW + 2000);
    expect(m["a/1"]?.cleared).toBeUndefined();
    m = noteMistake(m, "a/1", "knew", NOW + DAY);
    expect(m["a/1"]?.cleared).toBe(true);
    expect(pickMistakes(INDEX, { mistakes: m })).toEqual([]);
  });

  it("starts again if missed on the way, and again after it was cleared", () => {
    let m = noteMistake({}, "a/1", "missed", NOW);
    m = noteMistake(m, "a/1", "knew", NOW + DAY);
    m = noteMistake(m, "a/1", "missed", NOW + 2 * DAY);
    expect(m["a/1"]).toMatchObject({ since: NOW, right: [] });
    m = noteMistake(m, "a/1", "knew", NOW + 3 * DAY);
    m = noteMistake(m, "a/1", "knew", NOW + 4 * DAY);
    m = noteMistake(m, "a/1", "missed", NOW + 5 * DAY);
    expect(m["a/1"]).toMatchObject({ since: NOW + 5 * DAY });
    expect(m["a/1"]?.cleared).toBeUndefined();
  });

  it("a right answer to a question never missed changes nothing", () => {
    expect(noteMistake({}, "a/1", "knew", NOW)).toEqual({});
  });
});

describe("the course page's counts", () => {
  it("counts met, due and mistakes", () => {
    const state = met({ s1: { box: 1, lastAt: NOW - 3 * DAY } });
    state.mistakes = noteMistake({}, "a/2", "missed", NOW);
    const counts = reviewCounts(INDEX, state, NOW);
    expect(counts.met).toBe(INDEX.length);
    expect(counts.mistakes).toBe(1);
    // s1 due; the skills never graded are due too (a box never seen is due).
    expect(counts.due).toBe(INDEX.length);
  });
});
