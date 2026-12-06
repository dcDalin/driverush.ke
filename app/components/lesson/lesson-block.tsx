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

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import { BlockActions } from "./block-actions";
import {
  ActionsContext,
  BlockContext,
  type BlockStatus,
  LessonScopeContext,
  SceneParkedContext,
  useLesson,
} from "./lesson-runtime";
import { Explanation, said } from "./why";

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
  // One step on screen at a time (not in the authoring preview): a step
  // already reached but not shown stays mounted, hidden, so what it holds
  // (a pick not yet checked) is still there on the way back.
  const paged = actions?.step.paged ?? false;
  const offscreen = paged && index !== actions?.step.index;
  // Finished and out of sight: its scene gives back its canvas until shown.
  const parked = offscreen && status === "done";
  const card = info?.type !== "Read" && !paged;
  // A question's own teaching, read off the block as written: its hint
  // before an answer, its reason (`why`) after one. A road test holds both.
  const own = React.Children.toArray(children)[0];
  const props = (React.isValidElement(own) ? own.props : {}) as {
    why?: unknown;
    hint?: unknown;
  };
  const answered =
    Boolean(lesson.revise) ||
    Boolean(lesson.saved?.blocks[key] ?? actions?.feedbacks[key]);
  const explain =
    !lesson.test &&
    answered &&
    typeof props.why === "string" &&
    info?.type !== "Teach"
      ? props.why
      : null;
  const hint =
    !lesson.test &&
    !answered &&
    status === "active" &&
    typeof props.hint === "string"
      ? props.hint
      : null;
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
      hidden={offscreen || undefined}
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
            status === "active" && !openedOn && !paged && "lesson-block-in",
            card &&
              "-mx-4 border-y border-line bg-surface px-4 py-5 sm:mx-0 sm:rounded-soft sm:border",
          )}
        >
          {/* A scene whose code is not here yet (it is fetched before the
              lesson opens, so this is the rare miss) holds this block only. */}
          <React.Suspense fallback={<div className="min-h-48" aria-busy />}>
            {/* Done is looked at, not answered again; revising, its scene
                still plays and its words can still be tapped. */}
            <div inert={status === "done" && !lesson.revise}>
              <SceneParkedContext value={parked}>{children}</SceneParkedContext>
            </div>
          </React.Suspense>
          {hint ? <Hint text={hint} /> : null}
          {/* One step on screen: its buttons are the bar at the foot of
              the screen (`StepBar`), not a strip under it. */}
          {paged ? null : (
            <BlockActions
              id={key}
              active={status === "active"}
              card={card}
              scored={info?.scored ?? false}
              result={lesson.saved?.blocks[key]}
            />
          )}
          {explain ? <Explanation text={explain} /> : null}
        </div>
      </BlockContext>
    </section>
  );
}

/** A nudge for the question being answered: hidden until asked for. */
function Hint({ text }: { text: string }) {
  const [open, setOpen] = React.useState(false);
  if (!open) {
    return (
      <Button
        type="button"
        variant="quiet"
        size="sm"
        className="mt-3 -ml-2"
        onClick={() => setOpen(true)}
      >
        Show a hint
      </Button>
    );
  }
  return (
    <p className="dr-rise m-0 mt-3 rounded-soft border border-dashed border-ink/25 px-3.5 py-2.5 text-[15.5px] leading-snug text-ink">
      <span className="font-bold">Hint: </span>
      {said(text)}
    </p>
  );
}
