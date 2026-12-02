/**
 * The frame the MDX build puts around every block (`<LessonBlock id>`). It
 * shows the block only once the learner has reached it, marks it for the
 * scroll, gives the block its scope for `useBlock()`, and puts the block's
 * buttons and feedback under it (`block-actions.tsx`).
 *
 * As in Gonasi, a reading lies flat on the page, and anything that asks for
 * an action sits in a card that runs edge to edge on a phone. A block that
 * is done stays as it was answered, not dimmed.
 */
import * as React from "react";

import { cn } from "~/lib/utils";

import { BlockActions } from "./block-actions";
import {
  ActionsContext,
  BlockContext,
  type BlockStatus,
  LessonScopeContext,
  useLesson,
} from "./lesson-runtime";

export function LessonBlock({
  id,
  children,
}: {
  id: string;
  children?: React.ReactNode;
}) {
  const lesson = useLesson();
  const actions = React.use(ActionsContext);
  const scope = React.use(LessonScopeContext);
  const key = scope ? `${scope}/${id}` : id;
  const index = lesson.blocks.findIndex((b) => b.id === key);
  const status: BlockStatus =
    index < lesson.active
      ? "done"
      : index === lesson.active
        ? "active"
        : "ahead";
  const blockScope = React.useMemo(
    () => ({ id: key, index, status }),
    [key, index, status],
  );
  // The block a lesson opens on is there at once: only a block that
  // arrives later (Continue) fades up.
  const [openedOn] = React.useState(status === "active");
  if (index === -1 || (status === "ahead" && !lesson.preview)) return null;

  const info = lesson.blocks[index];
  const card = info?.type !== "Read";
  // A verdict is showing on the block being played (right, wrong, or a
  // guess's "let's see"): its picture stays in sight while it plays out.
  const judged =
    status === "active" &&
    Boolean(
      actions &&
      (actions.feedbacks[key] ??
        (actions.shown && actions.shown.tone !== "neutral")),
    );

  return (
    <section
      data-block={key}
      // Focused (not tabbed to) when it arrives, so Tab goes on from here.
      tabIndex={-1}
      // A review mixes lessons: each block takes its place in the session.
      style={{ order: index }}
      data-status={status}
      data-judged={judged || undefined}
      aria-current={status === "active" ? "step" : undefined}
      // Clear of the bar on top when Continue brings it up. The scroll
      // measures this element, so what moves as it arrives is the frame
      // inside it.
      className={cn(
        "outline-none",
        card ? "scroll-mt-[78px]" : "scroll-mt-[86px]",
      )}
    >
      <BlockContext value={blockScope}>
        <div
          className={cn(
            status === "active" && !openedOn && "lesson-block-in",
            card &&
              "-mx-4 border-y border-line bg-surface px-4 py-5 sm:mx-0 sm:rounded-soft sm:border",
          )}
        >
          {/* A scene whose code is not here yet (it is fetched before the
              lesson opens, so this is the rare miss) holds this block only. */}
          <React.Suspense fallback={<div className="min-h-48" aria-busy />}>
            <div inert={status === "done"}>{children}</div>
          </React.Suspense>
          <BlockActions
            id={key}
            active={status === "active"}
            card={card}
            scored={info?.scored ?? false}
            result={lesson.saved?.blocks[key]}
          />
        </div>
      </BlockContext>
    </section>
  );
}
