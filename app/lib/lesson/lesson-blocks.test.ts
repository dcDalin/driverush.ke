import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { describe, expect, it } from "vitest";

import { shapeLesson } from "./lesson-blocks";
import { isLessonFile } from "./remark-lesson-blocks";

const parse = (source: string): Root =>
  unified()
    .use(remarkParse)
    .use(remarkMdx)
    .use(remarkFrontmatter)
    .parse(source);

const shape = (source: string) => {
  const tree = parse(source);
  return { ...shapeLesson(tree, source), tree };
};

const LESSON = `---
objective: x
---

Some **reading** here.

And more.

---

A second read.

<Choice id="q" why="w">
  Pick one
  <Option correct>A</Option>
  <Option because="no">B</Option>
</Choice>
`;

describe("shaping a lesson into blocks", () => {
  it("makes Markdown runs reads, split at ---, and keeps block order", () => {
    const { blocks, problems } = shape(LESSON);
    expect(problems).toEqual([]);
    expect(blocks.map((b) => [b.id, b.type, b.scored])).toEqual([
      ["read-1", "Read", false],
      ["read-2", "Read", false],
      ["q", "Choice", true],
    ]);
  });

  it("wraps every block in a LessonBlock with its id", () => {
    const { tree } = shape(LESSON);
    const wrapped = tree.children.filter(
      (n) => n.type === "mdxJsxFlowElement" && n.name === "LessonBlock",
    );
    expect(wrapped).toHaveLength(3);
  });

  it("lifts options out of the paragraph Markdown puts them in", () => {
    const { elements } = shape(LESSON);
    const choice = elements[2];
    expect(choice?.children.map((c) => c.type)).toEqual([
      "paragraph",
      "mdxJsxFlowElement",
      "mdxJsxFlowElement",
    ]);
  });

  it("gives a block a new hash when, and only when, its own words change", () => {
    const before = shape(LESSON).blocks;
    const after = shape(
      LESSON.replace("<Option correct>A", "<Option correct>A2"),
    ).blocks;
    expect(after[0]?.hash).toBe(before[0]?.hash);
    expect(after[2]?.hash).not.toBe(before[2]?.hash);
  });

  it("does not score a guess or an exploration", () => {
    const { blocks } = shape(`<Choice id="g" predict>
  Guess
  <Option>A</Option>
</Choice>

<StoppingDistanceLab id="lab" mode="explore" />

<StoppingDistanceLab id="test" mode="challenge" />
`);
    expect(blocks.map((b) => b.scored)).toEqual([false, false, true]);
  });

  it("names what is wrong: no id, an unknown block, a missing why, a twin id", () => {
    const { problems } = shape(`<Choice>
  <Option correct>A</Option>
</Choice>

<Wobble id="w" />

<TrueFalse id="t" answer="true" why="w">x</TrueFalse>

<TrueFalse id="t" answer="true" why="w">y</TrueFalse>
`);
    expect(problems.join("\n")).toMatch(/has no id/);
    expect(problems.join("\n")).toMatch(/needs why/);
    expect(problems.join("\n")).toMatch(/<Wobble> is not a lesson block/);
    expect(problems.join("\n")).toMatch(/two blocks have this id/);
  });
});

describe("which files are lessons", () => {
  it("is MDX under app/content only", () => {
    expect(isLessonFile("/x/app/content/theory/a.mdx")).toBe(true);
    expect(isLessonFile("/x/app/guides/a.mdx")).toBe(false);
    expect(isLessonFile("/x/app/content/theory/course.ts")).toBe(false);
  });
});
