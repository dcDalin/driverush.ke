/**
 * `<Order>`: put the steps in order. Steps are written in the right order
 * and shown shuffled; the learner taps them into place (tap a placed one to
 * take it back), then Check. A miss marks the first step out of place and
 * says its `because`; Try again keeps the steps that were right.
 *
 *     <Order id="looks" why="...">
 *       At a STOP line, in what order do you look?
 *       <Step>Right</Step>
 *       <Step because="...">Left</Step>
 *     </Order>
 */
import * as React from "react";

import { Button } from "~/components/ui/button";
import { itemsScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { useQuestion } from "./use-question";

type StepProps = { because?: string; children?: React.ReactNode };

/** One step, in its right place among the others (read by `<Order>`). */
export function Step(_: StepProps) {
  return null;
}

/** Where the order first goes wrong, or -1 when it is right. */
function firstWrong(seq: readonly number[]): number {
  return seq.findIndex((v, i) => v !== i);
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

  const q = useQuestion<number[]>({
    block,
    why,
    ready: (a) => (a?.length ?? 0) === steps.length,
    judge: (seq) => {
      const at = firstWrong(seq);
      if (at === -1) return { right: true };
      const step = steps[seq[at] ?? 0];
      return {
        right: false,
        message:
          step?.props.because ?? `Step ${at + 1} is not in its place yet.`,
      };
    },
    score: (misses) => itemsScore(steps.length, misses),
    explore: (
      <WhyAnswers
        title="Tap any step to see why it sits where it does."
        answers={steps.map((s, i) => ({
          label: (
            <>
              {i + 1}. {s.props.children}
            </>
          ),
          correct: true,
          because: s.props.because ?? `This is step ${i + 1}.`,
        }))}
      />
    ),
  });

  // Try again keeps the right start of the order.
  const kept = React.useRef<number[] | null>(null);
  const { phase, answer, setAnswer } = q;
  React.useEffect(() => {
    if (phase === "wrong" && answer) {
      const at = firstWrong(answer);
      kept.current = answer.slice(0, Math.max(0, at));
    }
    if (phase === "answering" && answer === null && kept.current) {
      const keep = kept.current;
      kept.current = null;
      setAnswer(keep);
    }
  }, [phase, answer, setAnswer]);

  // Every step tried in a place and found wrong there: when that place is
  // the next to fill, it cannot be tried again.
  const ruledFor = (slot: number) =>
    q.missed.flatMap((tried) => {
      const at = firstWrong(tried);
      const step = tried[at];
      return at === slot && step !== undefined ? [step] : [];
    });
  const seq = q.showAnswer ? steps.map((_, i) => i) : (q.answer ?? []);
  const wrongAt = q.phase === "wrong" ? firstWrong(seq) : -1;
  const left = pool.filter((i) => !seq.includes(i));
  const ruled = ruledFor(seq.length);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {steps.map((_, slot) => {
          const at = seq[slot];
          const step = at === undefined ? undefined : steps[at];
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
                  onClick={() => {
                    feel("tap");
                    q.setAnswer(seq.filter((v) => v !== at));
                  }}
                  className={cn(
                    "h-auto min-h-12 flex-1 justify-start border-2 px-3 py-2.5 text-left text-[15.5px] whitespace-normal disabled:opacity-100",
                    q.showAnswer &&
                      "border-success-line bg-success-soft text-success-strong",
                    slot === wrongAt &&
                      "dr-shake border-danger-line bg-danger-soft text-danger-strong",
                    q.phase === "wrong" &&
                      slot < wrongAt &&
                      "border-success-line",
                  )}
                >
                  {step.props.children}
                </Button>
              ) : (
                <span className="h-12 flex-1 rounded-soft border-2 border-dashed border-line" />
              )}
            </li>
          );
        })}
      </ol>
      {left.length > 0 && !q.showAnswer ? (
        <div
          role="group"
          className="flex flex-wrap gap-2.5 border-t border-line pt-4"
        >
          {left.map((i) => (
            <Button
              key={i}
              type="button"
              variant="paper"
              disabled={q.locked || ruled.includes(i)}
              onClick={() => {
                feel("tap");
                q.setAnswer([...seq, i]);
              }}
              className={cn(
                "lesson-press h-auto min-h-12 border-2 px-3 py-2 text-left text-[15px] whitespace-normal disabled:opacity-100",
                q.locked && !ruled.includes(i) && "opacity-60",
                ruled.includes(i) &&
                  "border-danger-line/60 bg-transparent text-ink-2 line-through decoration-danger-line shadow-none",
              )}
            >
              {steps[i]?.props.children}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
