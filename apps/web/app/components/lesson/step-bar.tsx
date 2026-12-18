/**
 * The bar at the foot of the screen, one step on screen at a time
 * (Brilliant's way, in DriveRush's colours): the live step's buttons and
 * verdict (`BlockActions` in its bar form), tinted green or red as the
 * verdict lands; a round Back to look at finished steps; and, on a step
 * looked at again, Next towards the live one.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  ChevronLeftIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { BlockActions } from "./block-actions";
import { ActionsContext, useLesson } from "./lesson-runtime";

/** Publishes the bar's height (`--step-bar-h`): the page keeps that much room below. */
function useBarHeight() {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const set = () =>
      root.style.setProperty("--step-bar-h", `${el.offsetHeight}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.style.removeProperty("--step-bar-h");
    };
  }, []);
  return ref;
}

export function StepBar() {
  const actions = React.use(ActionsContext);
  const lesson = useLesson();
  const bar = useBarHeight();
  if (!actions) return null;
  const { step } = actions;
  const info = lesson.blocks[step.index];
  if (!info) return null;
  const tone = step.viewing ? "neutral" : (actions.shown?.tone ?? "neutral");
  const banded =
    tone !== "neutral" &&
    Boolean(actions.shown?.title ?? actions.shown?.message);

  const back =
    step.index > 0 ? (
      <Button
        type="button"
        variant="paper"
        aria-label="Back a step"
        onClick={step.back}
        className="size-14 shrink-0 rounded-full p-0"
      >
        <Icon icon={ChevronLeftIcon} size={22} />
      </Button>
    ) : null;

  return (
    <div
      ref={bar}
      className={cn(
        "step-bar fixed inset-x-0 bottom-0 z-20 border-t px-4",
        "transition-colors duration-200",
        banded && tone === "right" && "border-success-line bg-success-soft",
        banded && tone === "wrong" && "border-danger-line bg-danger-soft",
        !banded && "border-line bg-paper",
      )}
    >
      <div className="relative mx-auto flex max-w-xl flex-col gap-3">
        {step.viewing ? (
          <>
            <p className="m-0 text-[13.5px] font-semibold text-ink-2">
              {step.revise ? "Revising" : "Looking back"}: step {step.index + 1}{" "}
              of {step.total}
            </p>
            <div className="flex items-center gap-3">
              {back}
              <Button
                type="button"
                size="xl"
                variant="ink"
                data-primary=""
                onClick={step.forward}
                className="min-w-0 flex-1"
              >
                {step.revise && step.index + 1 >= step.total
                  ? "Done revising"
                  : "Next"}
                <Icon icon={ArrowRightIcon} size={18} />
              </Button>
            </div>
          </>
        ) : (
          <BlockActions
            id={info.id}
            active
            card={false}
            scored={info.scored}
            result={lesson.saved?.blocks[info.id]}
            bar
            lead={back}
          />
        )}
      </div>
    </div>
  );
}
