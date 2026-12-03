import { describe, expect, it } from "vitest";

import { BookIcon } from "~/components/brand/icons";
import { theoryLessons } from "~/content/theory/course";

import { LESSON_ICONS, lessonIcon } from "./lesson-icons";

describe("lesson icons", () => {
  it("gives every lesson an icon of its own", () => {
    const drawn = theoryLessons().map(({ lesson }) =>
      JSON.stringify(lessonIcon(lesson.id)),
    );
    expect(drawn).not.toContain(JSON.stringify(BookIcon));
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it("draws no lesson the course has dropped", () => {
    const ids = new Set(theoryLessons().map(({ lesson }) => lesson.id));
    expect(Object.keys(LESSON_ICONS).filter((id) => !ids.has(id))).toEqual([]);
  });
});
