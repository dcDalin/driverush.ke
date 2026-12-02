import { describe, expect, it } from "vitest";

import type { TheoryChapter } from "~/content/theory/course";

import {
  courseStops,
  lessonsDone,
  nextStop,
  theoryStarted,
} from "./course-progress";

const CHAPTERS: TheoryChapter[] = [
  {
    id: "one",
    n: 1,
    title: "One",
    handbookUnits: [1],
    lessons: [
      { id: "a", title: "A", file: "a.mdx" },
      { id: "b", title: "B", file: "b.mdx" },
    ],
    roadTestFile: "one-test.mdx",
  },
  {
    id: "two",
    n: 2,
    title: "Two",
    handbookUnits: [2],
    lessons: [{ id: "c", title: "C", file: "c.mdx" }],
    roadTestFile: "two-test.mdx",
  },
];

const empty = { lessons: {}, play: {}, roadTests: {} };

describe("the theory path", () => {
  it("is each chapter's lessons then its road test, the first one next", () => {
    const stops = courseStops(CHAPTERS, empty);
    expect(
      stops.map((s) =>
        s.kind === "lesson" ? s.lesson.id : `rt:${s.chapter.id}`,
      ),
    ).toEqual(["a", "b", "rt:one", "c", "rt:two"]);
    expect(stops.map((s) => s.state)).toEqual([
      "next",
      "todo",
      "todo",
      "todo",
      "todo",
    ]);
    expect(theoryStarted(empty)).toBe(false);
  });

  it("goes on past what is done, to the road test once the lessons are", () => {
    const stops = courseStops(CHAPTERS, {
      lessons: {
        a: { blocks: {}, doneAt: 1, stars: 3 },
        b: { blocks: {}, doneAt: 2 },
      },
      play: {},
      roadTests: {},
    });
    const next = nextStop(stops);
    expect(next?.kind).toBe("road_test");
    expect(next?.href).toBe("/theory/one/road-test");
    expect(lessonsDone(stops)).toEqual({ done: 2, total: 3 });
  });

  it("carries on from the stop last finished, even further on", () => {
    // Chapter two's lesson done first: its road test is next, not lesson a.
    const stops = courseStops(CHAPTERS, {
      lessons: { c: { blocks: {}, doneAt: 5, lastDoneAt: 5 } },
      play: {},
      roadTests: {},
    });
    expect(nextStop(stops)?.href).toBe("/theory/two/road-test");
    // Then lesson a, played after: lesson b is next.
    const later = courseStops(CHAPTERS, {
      lessons: {
        c: { blocks: {}, doneAt: 5, lastDoneAt: 5 },
        a: { blocks: {}, doneAt: 9, lastDoneAt: 9 },
      },
      play: {},
      roadTests: {},
    });
    expect(nextStop(later)).toMatchObject({
      kind: "lesson",
      lesson: { id: "b" },
    });
    // Everything after the last one done: back to the first not done.
    const wrap = courseStops(CHAPTERS, {
      lessons: { c: { blocks: {}, doneAt: 5, lastDoneAt: 5 } },
      play: {},
      roadTests: { two: { best: 90, tries: 1, lastAt: 6, passedAt: 6 } },
    });
    expect(nextStop(wrap)).toMatchObject({
      kind: "lesson",
      lesson: { id: "a" },
    });
  });

  it("keeps a road test taken early inside its own chapter", () => {
    // Failed with no lessons played: the chapter's first lesson, not two.
    const failed = courseStops(CHAPTERS, {
      lessons: {},
      play: {},
      roadTests: { one: { best: 40, tries: 1, lastAt: 3 } },
    });
    expect(nextStop(failed)).toMatchObject({
      kind: "lesson",
      lesson: { id: "a" },
    });
    // Passed with a lesson left: that lesson still comes first.
    const passed = courseStops(CHAPTERS, {
      lessons: { a: { blocks: {}, doneAt: 1, lastDoneAt: 1 } },
      play: {},
      roadTests: { one: { best: 90, tries: 1, lastAt: 3, passedAt: 3 } },
    });
    expect(nextStop(passed)).toMatchObject({
      kind: "lesson",
      lesson: { id: "b" },
    });
    // Failed with every lesson done: the test again.
    const again = courseStops(CHAPTERS, {
      lessons: {
        a: { blocks: {}, doneAt: 1, lastDoneAt: 1 },
        b: { blocks: {}, doneAt: 2, lastDoneAt: 2 },
      },
      play: {},
      roadTests: { one: { best: 40, tries: 1, lastAt: 3 } },
    });
    expect(nextStop(again)?.href).toBe("/theory/one/road-test");
  });

  it("says Continue for a lesson half done, not for one finished before", () => {
    const half = courseStops(CHAPTERS, {
      lessons: {},
      play: {
        a: {
          startedAt: 5,
          blocks: { q: { score: 100, tries: 1, revealed: false, hash: "x" } },
        },
      },
      roadTests: {},
    });
    expect(half[0]).toMatchObject({ state: "next", inProgress: true });
    expect(
      theoryStarted({
        lessons: {},
        play: half[0]
          ? {
              a: {
                startedAt: 5,
                blocks: {
                  q: { score: 100, tries: 1, revealed: false, hash: "x" },
                },
              },
            }
          : {},
        roadTests: {},
      }),
    ).toBe(true);
    const ended = courseStops(CHAPTERS, {
      lessons: { a: { blocks: {}, doneAt: 1, lastDoneAt: 9 } },
      play: {
        a: {
          startedAt: 5,
          blocks: { q: { score: 100, tries: 1, revealed: false, hash: "x" } },
        },
      },
      roadTests: {},
    });
    expect(ended[0]).toMatchObject({ state: "done", inProgress: false });
  });

  it("is all done when every lesson and road test is", () => {
    const stops = courseStops(CHAPTERS, {
      lessons: {
        a: { blocks: {}, doneAt: 1 },
        b: { blocks: {}, doneAt: 1 },
        c: { blocks: {}, doneAt: 1 },
      },
      play: {},
      roadTests: {
        one: { best: 90, tries: 1, lastAt: 1, passedAt: 1 },
        two: { best: 85, tries: 1, lastAt: 1, passedAt: 1 },
      },
    });
    expect(nextStop(stops)).toBeNull();
  });
});
