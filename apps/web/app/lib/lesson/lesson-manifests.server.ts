/**
 * Every theory lesson's blocks, read from its MDX file the way the build
 * reads it (`lesson-blocks.ts`), in Node: for the course catalog
 * (`catalog-build.server.ts`) and the lesson checks (`lessons-check.ts`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Root } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";

import {
  roadTestId,
  THEORY_COURSE,
  type TheoryChapter,
  type TheoryLesson,
} from "~/content/theory/course";

import type { BlockInfo } from "./block-types";
import { shapeLesson } from "./lesson-blocks";

/** A lesson file's tree, as written (not yet shaped into blocks), with the build's Markdown (GFM). */
export function parseLesson(source: string): Root {
  return unified()
    .use(remarkParse)
    .use(remarkMdx)
    .use(remarkGfm)
    .use(remarkFrontmatter)
    .parse(source);
}

export type LessonManifest = {
  chapter: TheoryChapter;
  lesson: TheoryLesson;
  blocks: BlockInfo[];
};

/** The folder lessons live in, from the app folder. */
export const theoryDir = (appDir: string) => join(appDir, "content", "theory");

/** Every listed lesson's blocks, in course order. */
export function lessonManifests(appDir: string): LessonManifest[] {
  const dir = theoryDir(appDir);
  return THEORY_COURSE.chapters.flatMap((chapter: TheoryChapter) =>
    chapter.lessons.map((lesson) => {
      const source = readFileSync(join(dir, lesson.file), "utf8");
      return {
        chapter,
        lesson,
        blocks: shapeLesson(parseLesson(source), source).blocks,
      };
    }),
  );
}

export type RoadTestManifest = {
  chapter: TheoryChapter;
  /** The road test's id (`roadTestId`), what its questions are saved under. */
  id: string;
  file: string;
  blocks: BlockInfo[];
};

/** Every chapter's road-test questions (`roadTestFile`), in course order. */
export function roadTestManifests(appDir: string): RoadTestManifest[] {
  const dir = theoryDir(appDir);
  return THEORY_COURSE.chapters.map((chapter: TheoryChapter) => {
    const source = readFileSync(join(dir, chapter.roadTestFile), "utf8");
    return {
      chapter,
      id: roadTestId(chapter),
      file: chapter.roadTestFile,
      blocks: shapeLesson(parseLesson(source), source).blocks,
    };
  });
}
