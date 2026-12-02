import { describe, expect, it } from "vitest";

import { THEORY_COURSE, THEORY_PATH } from "~/content/theory/course";

import { courseStops } from "./course-progress";
import {
  chapterGroups,
  chapterReturn,
  pathOffset,
  stopAction,
  stopStatus,
} from "./course-tree";

const empty = { lessons: {}, play: {}, roadTests: {} };
const chapters = THEORY_COURSE.chapters;

describe("the course page's chapters", () => {
  it("keeps each chapter's lessons, then its road test", () => {
    const groups = chapterGroups(chapters, courseStops(chapters, empty));
    expect(groups.map((g) => g.chapter.id)).toEqual(chapters.map((c) => c.id));
    for (const g of groups) {
      expect(g.stops.at(-1)?.kind).toBe("road_test");
      expect(g.total).toBe(g.chapter.lessons.length);
      expect(g.done).toBe(0);
    }
    expect(groups[0]?.current).toBe(true);
    expect(groups.slice(1).some((g) => g.current)).toBe(false);
  });

  it("calls a chapter complete once every lesson is done", () => {
    const first = chapters[0]!;
    const lessons = Object.fromEntries(
      first.lessons.map((l, i) => [
        l.id,
        { blocks: {}, doneAt: 1000 + i, stars: 3 },
      ]),
    );
    const groups = chapterGroups(
      chapters,
      courseStops(chapters, { ...empty, lessons }),
    );
    expect(groups[0]?.complete).toBe(true);
    // Its road test is next, so the chapter is still the one being played.
    expect(groups[0]?.current).toBe(true);
    expect(groups[1]?.complete).toBe(false);
  });
});

describe("the path's zig-zag", () => {
  it("swings both ways within one swing, the same every time", () => {
    const offsets = Array.from({ length: 16 }, (_, i) => pathOffset(i));
    expect(offsets[0]).toBe(0);
    expect(Math.max(...offsets)).toBe(1);
    expect(Math.min(...offsets)).toBe(-1);
    expect(offsets.slice(8)).toEqual(offsets.slice(0, 8));
  });
});

describe("a stop's words", () => {
  it("says what a lesson is and what a tap does", () => {
    const [next, todo] = courseStops(chapters, empty);
    expect(stopStatus(next!, false)).toBe("Up next");
    expect(stopAction(next!)).toBe("Start");
    expect(stopStatus(todo!, false)).toBe("Not started");
    expect(stopStatus(todo!, true)).toBe("Needs a pass");
  });

  it("sends a learner back to their chapter", () => {
    expect(chapterReturn(THEORY_PATH, "reading-the-road")).toBe(
      `${THEORY_PATH}?chapter=reading-the-road`,
    );
  });
});
