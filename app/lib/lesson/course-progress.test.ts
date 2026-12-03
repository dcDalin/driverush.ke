import { describe, expect, it } from "vitest";

import type { TheoryChapter } from "~/content/theory/course";

import {
  courseStops,
  lessonsDone,
  nextStop,
  type Stop,
  theoryStarted,
  weightPercent,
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

describe("how far through a lesson (Gonasi's way)", () => {
  const BLOCKS = {
    a: [
      { id: "x", hash: "aaaaaaaaaaaa", weight: 5 },
      { id: "y", hash: "bbbbbbbbbbbb", weight: 3 },
      { id: "z", hash: "cccccccccccc", weight: 2 },
    ],
    b: [{ id: "q", hash: "dddddddddddd", weight: 4 }],
    c: [{ id: "r", hash: "eeeeeeeeeeee", weight: 1 }],
  };
  const lesson = (stops: Stop[], id: string) =>
    stops.find((s) => s.kind === "lesson" && s.lesson.id === id) as Extract<
      Stop,
      { kind: "lesson" }
    >;

  it("counts the weight of the blocks answered on their words as they are now", () => {
    const stops = courseStops(
      CHAPTERS,
      {
        ...empty,
        lessons: {
          a: {
            blocks: {
              x: { score: 100, hash: "aaaaaaaaaaaa" },
              // Answered before its words changed: does not count.
              y: { score: 100, hash: "000000000000" },
            },
          },
        },
      },
      BLOCKS,
    );
    expect(lesson(stops, "a")).toMatchObject({
      weightDone: 5,
      weightTotal: 10,
      percent: 50,
    });
  });

  it("is 100 only once the lesson is finished", () => {
    const all = {
      x: { score: 100, hash: "aaaaaaaaaaaa" },
      y: { score: 100, hash: "bbbbbbbbbbbb" },
      z: { score: 100, hash: "cccccccccccc" },
    };
    const playing = courseStops(
      CHAPTERS,
      { ...empty, lessons: { a: { blocks: all } } },
      BLOCKS,
    );
    expect(lesson(playing, "a").percent).toBe(99);
    const finished = courseStops(
      CHAPTERS,
      { ...empty, lessons: { a: { blocks: {}, doneAt: 1 } } },
      BLOCKS,
    );
    expect(lesson(finished, "a").percent).toBe(100);
  });

  it("gives a chapter the share of its lessons' weight", () => {
    const stops = courseStops(
      CHAPTERS,
      { ...empty, lessons: { a: { blocks: {}, doneAt: 1 } } },
      BLOCKS,
    );
    const one = stops.filter((s) => s.chapter.id === "one");
    // 10 of a's 10 and 0 of b's 4.
    expect(weightPercent(one)).toBe(71);
    expect(weightPercent(stops.filter((s) => s.chapter.id === "two"))).toBe(0);
  });

  it("takes the database's count when it is ahead of the phone", () => {
    const stops = courseStops(CHAPTERS, empty, BLOCKS, {
      a: { weightDone: 8, done: false, doneAt: null },
      b: { weightDone: 4, done: true, doneAt: "2026-12-02T08:00:00Z" },
    });
    expect(lesson(stops, "a").percent).toBe(80);
    expect(lesson(stops, "b")).toMatchObject({ state: "done", percent: 100 });
  });

  it("keeps the phone's count when it is ahead of the database", () => {
    const stops = courseStops(
      CHAPTERS,
      {
        ...empty,
        lessons: { a: { blocks: { x: { score: 1, hash: "aaaaaaaaaaaa" } } } },
      },
      BLOCKS,
      { a: { weightDone: 2, done: false, doneAt: null } },
    );
    expect(lesson(stops, "a").weightDone).toBe(5);
  });
});
