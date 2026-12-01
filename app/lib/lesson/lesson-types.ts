/**
 * The module the MDX build makes of a theory lesson. Types only: the
 * frontmatter's rules are `lesson-frontmatter.ts`.
 */
import type * as React from "react";

import type { BlockInfo } from "./block-types";

/** A compiled lesson file. */
export type LessonModule = {
  default: React.ComponentType<{
    components?: Record<string, React.ComponentType<never>>;
  }>;
  frontmatter: unknown;
  blocks: BlockInfo[];
  /** Every tag the lesson writes (`remark-lesson-blocks.ts`). */
  uses?: string[];
};

/** A lesson's objective, already checked at build (`lessons:check`). */
export function objectiveOf(lesson: LessonModule): string {
  const objective = (lesson.frontmatter as { objective?: unknown } | null)
    ?.objective;
  return typeof objective === "string" ? objective : "";
}
