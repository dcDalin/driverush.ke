import { describe, expect, it } from "vitest";

import { practiceShown } from "./practice-shown";
import type { ReviewBlock } from "./review";

const block = (lesson: string, id: string): ReviewBlock => ({
  lesson,
  block: id,
  type: "MultipleChoice",
  weight: 1,
  hash: "h",
  skills: ["s1"],
});

const INDEX = [
  block("l1", "q1"),
  block("l1", "q2"),
  block("l1", "q3"),
  block("l2", "q1"),
];

const met = (ids: string[]) => ({
  l1: {
    blocks: Object.fromEntries(ids.map((id) => [id, { score: 1, hash: "h" }])),
  },
});

const saved = (state: object, version = 2) =>
  JSON.stringify({ state, version });

describe("practiceShown", () => {
  it("shows nothing without a store, a broken one, or the unreleased version 1", () => {
    const none = { review: false, mistakes: false };
    expect(practiceShown(null, INDEX)).toEqual(none);
    expect(practiceShown("", INDEX)).toEqual(none);
    expect(practiceShown("{not json", INDEX)).toEqual(none);
    expect(
      practiceShown(saved({ lessons: met(["q1", "q2", "q3"]) }, 1), INDEX),
    ).toEqual(none);
  });

  it("shows Review once enough questions are met", () => {
    expect(practiceShown(saved({ lessons: met(["q1", "q2"]) }), INDEX)).toEqual(
      { review: false, mistakes: false },
    );
    expect(
      practiceShown(saved({ lessons: met(["q1", "q2", "q3"]) }), INDEX),
    ).toEqual({ review: true, mistakes: false });
  });

  it("shows Mistakes while one is left, not once cleared", () => {
    const left = { "l2/q1": { since: 1, at: 1, right: [] } };
    const cleared = { "l2/q1": { since: 1, at: 1, right: [], cleared: true } };
    expect(practiceShown(saved({ mistakes: left }), INDEX)).toEqual({
      review: false,
      mistakes: true,
    });
    expect(practiceShown(saved({ mistakes: cleared }), INDEX)).toEqual({
      review: false,
      mistakes: false,
    });
  });
});
