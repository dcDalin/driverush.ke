/**
 * `<Order>`: put the steps in order. Steps are written in the right order
 * and shown shuffled; the learner taps them into place (tap a placed one, it
 * wears an ×, to take it back), then Check. The steps still to place keep
 * their order. The answer is kept by slot: a step taken back leaves its
 * slot empty, and the next goes in the first empty one. A miss marks the
 * first step out of place and says its `because`; Try again keeps every
 * step that is in its right slot, wherever it is.
 *
 *     <Order id="looks" why="...">
 *       At a STOP line, in what order do you look?
 *       <Step>Right</Step>
 *       <Step because="...">Left</Step>
 *     </Order>
 */
import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { CloseIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { itemsScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { Rich, textOf } from "./rich";
import { InAnswer } from "./term";
import { useQuestion } from "./use-question";

type StepProps = {
  because?: string;
  /** In a `<WorkedExample scene>`: the moment (s) the picture holds on. */
  at?: number;
  children?: React.ReactNode;
};

/** One step, in its right place among the others (read by `<Order>`). */
export function Step(_: StepProps) {
  return null;
}

/** One slot per step: the step put there, or null while it is empty. */
type Slots = (number | null)[];

/** Where the order first goes wrong, or -1 when it is right. */
function firstWrong(seq: Slots): number {
  return seq.findIndex((v, i) => v !== i);
}

/** An answer as one slot per step (one saved as a plain list included). */
function slotsOf(answer: Slots | null, size: number): Slots {
  return Array.from({ length: size }, (_, i) => answer?.[i] ?? null);
}

export function Order({
  id,
  why,
  children,
}: {
  id: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const feel = useFeel();
  const steps = partsOf(children, Step);
  const prompt = promptOf(children, [Step]);
  const pool = React.useMemo(() => {
    const shuffled = seededShuffle(
      steps.map((_, i) => i),
      id,
    );
    // Never start already solved.
    return shuffled.every((v, i) => v === i) ? shuffled.reverse() : shuffled;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, steps.length]);

  const q = useQuestion<Slots>({
    block,
    why,
    ready: (a) =>
      (a?.length ?? 0) === steps.length && (a ?? []).every((v) => v !== null),
    judge: (seq) => {
      const at = firstWrong(seq);
      if (at === -1) return { right: true };
      const step = steps[seq[at] ?? 0];
      return {
        right: false,
        message:
          step?.props.because ??
          (at === 0
            ? "That is not the first step."
            : `The first ${at === 1 ? "step is" : `${at} steps are`} right; the next one is not.`),
      };
    },
    score: (misses) => itemsScore(steps.length, misses),
    explore: (
      <WhyAnswers
        title="Choose any step to see why it sits where it does."
        answers={steps.map((s, i) => ({
          label: (
            <>
              {i + 1}. <Rich>{s.props.children}</Rich>
            </>
          ),
          correct: true,
          because: s.props.because ?? `This is step ${i + 1}.`,
        }))}
      />
    ),
  });

  // Try again keeps every step that sits in its right slot.
  const kept = React.useRef<Slots | null>(null);
  const { phase, answer, setAnswer } = q;
  React.useEffect(() => {
    if (phase === "wrong" && answer) {
      kept.current = slotsOf(answer, steps.length).map((v, i) =>
        v === i ? v : null,
      );
    }
    if (phase === "answering" && answer === null && kept.current) {
      const keep = kept.current;
      kept.current = null;
      if (keep.some((v) => v !== null)) setAnswer(keep);
    }
  }, [phase, answer, setAnswer, steps.length]);

  const seq: Slots = q.showAnswer
    ? steps.map((_, i) => i)
    : slotsOf(q.answer, steps.length);
  const wrongAt = q.phase === "wrong" ? firstWrong(seq) : -1;
  const placed = new Set(seq.filter((v): v is number => v !== null));
  const left = pool.filter((i) => !placed.has(i));

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {steps.map((_, slot) => {
          const at = seq[slot];
          const step = at === undefined || at === null ? undefined : steps[at];
          return (
            <li key={slot} className="flex items-center gap-3">
              <span className="w-6 shrink-0 text-right text-[15px] font-bold text-ink-2">
                {slot + 1}
              </span>
              {step ? (
                <Button
                  type="button"
                  variant="paper"
                  disabled={q.locked}
                  aria-label={
                    q.locked
                      ? undefined
                      : `${textOf(step.props.children) || `Step ${slot + 1}`}: take it back`
                  }
                  onClick={() => {
                    feel("tap");
                    q.setAnswer(seq.map((v) => (v === at ? null : v)));
                  }}
                  className={cn(
                    "lt-text h-auto min-h-12 min-w-0 flex-1 shrink justify-between gap-3 border-2 px-3 py-2.5 text-left whitespace-normal select-none disabled:opacity-100",
                    q.showAnswer &&
                      "border-success-line bg-success-soft text-success-strong",
                    slot === wrongAt &&
                      "dr-shake border-danger-line bg-danger-soft text-danger-strong",
                    q.phase === "wrong" && at === slot && "border-success-line",
                  )}
                >
                  <span className="min-w-0">
                    <InAnswer>
                      <Rich>{step.props.children}</Rich>
                    </InAnswer>
                  </span>
                  {q.locked ? null : (
                    <Icon
                      icon={CloseIcon}
                      size={16}
                      className="shrink-0 text-ink-3"
                    />
                  )}
                </Button>
              ) : (
                <span className="h-12 flex-1 rounded-soft border-2 border-dashed border-line" />
              )}
            </li>
          );
        })}
      </ol>
      {/* The steps still to place, packed (no gaps). With all placed, a
          line of the same height keeps Check from jumping up. */}
      {!q.showAnswer ? (
        <div
          role="group"
          aria-label="Steps to place"
          className="flex min-h-[4.25rem] flex-wrap content-start gap-2.5 border-t border-line pt-4"
        >
          {left.length === 0 ? (
            <p className="m-0 self-center text-[14.5px] text-ink-2">
              All placed. Tap a step to take it back.
            </p>
          ) : (
            left.map((i) => (
              <Button
                key={i}
                type="button"
                variant="paper"
                disabled={q.locked}
                data-nudge-target=""
                onClick={() => {
                  feel("tap");
                  const next = [...seq];
                  const free = next.indexOf(null);
                  if (free === -1) return;
                  next[free] = i;
                  q.setAnswer(next);
                }}
                // A step is never struck out: one in the wrong place is
                // still a step of the order. The slot it was wrong in is
                // what the answer marks (red, above).
                className={cn(
                  "lesson-press lt-text h-auto min-h-12 max-w-full min-w-0 shrink border-2 px-3 py-2 text-left whitespace-normal select-none disabled:opacity-100",
                  q.locked && "opacity-60",
                )}
              >
                <InAnswer>
                  <Rich>{steps[i]?.props.children}</Rich>
                </InAnswer>
              </Button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
