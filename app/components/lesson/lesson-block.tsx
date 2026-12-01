/**
 * The frame the MDX build puts around every block (`<LessonBlock id>`). It
 * shows the block only once the learner has reached it, marks it for the
 * scroll, and gives the block its scope for `useBlock()`.
 */
import * as React from "react";

import { cn } from "~/lib/utils";

import { BlockContext, type BlockStatus, useLesson } from "./lesson-runtime";

export function LessonBlock({
  id,
  children,
}: {
  id: string;
  children?: React.ReactNode;
}) {
  const lesson = useLesson();
  const index = lesson.blocks.findIndex((b) => b.id === id);
  const status: BlockStatus =
    index < lesson.active
      ? "done"
      : index === lesson.active
        ? "active"
        : "ahead";
  const scope = React.useMemo(
    () => ({ id, index, status }),
    [id, index, status],
  );
  if (index === -1 || (status === "ahead" && !lesson.preview)) return null;

  return (
    <section
      data-block={id}
      data-status={status}
      aria-current={status === "active" ? "step" : undefined}
      className={cn(
        "scroll-mt-20",
        status === "active" && "dr-rise",
        status === "done" && "opacity-75",
      )}
    >
      <BlockContext value={scope}>
        <div inert={status === "done"}>{children}</div>
      </BlockContext>
    </section>
  );
}
