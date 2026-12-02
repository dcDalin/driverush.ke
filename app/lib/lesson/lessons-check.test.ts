import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { LESSON_COMPONENTS } from "~/components/lesson/lesson-components";

import { BLOCK_PARTS, BLOCK_TYPES, KNOWN_TAGS } from "./block-types";
import { checkLessons, checkLessonSource } from "./lessons-check";

describe("the theory lessons", () => {
  it("have no problems (npm run lessons:check)", () => {
    expect(checkLessons(join(import.meta.dirname, "..", ".."))).toEqual([]);
  });

  it("have a component for every tag a lesson may write", () => {
    const missing = [...KNOWN_TAGS].filter(
      (tag) => !Object.hasOwn(LESSON_COMPONENTS, tag),
    );
    expect(missing).toEqual([]);
    expect(Object.keys(BLOCK_TYPES).length).toBeGreaterThan(5);
    expect(BLOCK_PARTS.has("Option")).toBe(true);
  });
});

describe("the lesson rules", () => {
  const front = `---
objective: Something to learn here.
minutes: 4
sources:
  - handbook: 10
    pages: "44"
---
`;
  const actions = Array.from(
    { length: 8 },
    (_, i) =>
      `<TrueFalse id="t${i}" answer="true" why="w" skills="stop-sign">s</TrueFalse>`,
  ).join("\n\n");

  it("passes a lesson that keeps them", () => {
    expect(
      checkLessonSource(`${front}\nRead this.\n\n${actions}\n`, "x"),
    ).toEqual([]);
  });

  it("wants a because on every wrong answer", () => {
    const problems = checkLessonSource(
      `${front}\n${actions}\n\n<Choice id="c" why="w">\n  Q\n  <Option correct>A</Option>\n  <Option>B</Option>\n</Choice>\n`,
      "x",
    );
    expect(problems.join("\n")).toMatch(/"B" needs a because/);
  });

  it("refuses two reads in a row, long reads, too few actions, em dashes", () => {
    const long = Array.from({ length: 70 }, () => "word").join(" ");
    const problems = checkLessonSource(
      `${front}\nOne.\n\n---\n\nTwo — here.\n\n<TrueFalse id="t" answer="true" why="w">s</TrueFalse>\n\n${long}\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/follows another reading block/);
    expect(problems).toMatch(/keep a reading block to 60/);
    expect(problems).toMatch(/needs 8/);
    expect(problems).toMatch(/em dash/);
  });

  it("wants every scored block to name real skills", () => {
    const problems = checkLessonSource(
      `${front}\n${actions}\n\n<TrueFalse id="a" answer="true" why="w">s</TrueFalse>\n\n<TrueFalse id="b" answer="true" why="w" skills="no-such-skill">s</TrueFalse>\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/a: a scored block names its skills/);
    expect(problems).toMatch(/no skill "no-such-skill"/);
  });

  it("checks the frontmatter and the signs named", () => {
    const problems = checkLessonSource(
      `---\nminutes: 4\n---\n\n${actions}\n\n<Choice id="c" why="w">\n  Q <SignArt slug="no-such-sign" />\n  <Option correct>A</Option>\n</Choice>\n`,
      "x",
    ).join("\n");
    expect(problems).toMatch(/frontmatter objective/);
    expect(problems).toMatch(/names no sign/);
  });

  it("holds a road test's own questions to its rules", () => {
    const problems = checkLessonSource(
      `${front}\nRead this.\n\n${actions}\n\n<Choice id="g" predict>\n  Q\n  <Option>A</Option>\n</Choice>\n`,
      "x",
      { roadTest: true },
    ).join("\n");
    expect(problems).toMatch(/asks questions only \(no Read\)/);
    expect(problems).toMatch(/g: a road test has no guesses/);
    expect(problems).toMatch(/a road test needs 12/);
  });
});
