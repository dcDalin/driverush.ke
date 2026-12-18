/**
 * `<Estimate>`: a guess on a scale (a stopping distance, a gap in seconds),
 * set with a slider. On Check the true value slides in on the same scale
 * from the guess, the gap between them shaded, the band of right answers
 * (`tolerance` either side) drawn round it. One go: full marks within the
 * tolerance, then less, to 0 at three times it.
 *
 *     <Estimate id="stop-at-80" min={0} max={120} step={1} unit="m"
 *       answer={53} tolerance={6} why="..." skills="stopping-distance">
 *       At 80 km/h on a dry road, how many metres does a car need to stop?
 *     </Estimate>
 */
import { Slider } from "@workspace/ui/components/ui/slider";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { estimateScore } from "~/lib/lesson/score";

import { useBlock } from "../lesson-runtime";
import { Prompt } from "./parts";
import { useQuestion } from "./use-question";

const num = (v: number | string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** A value as the lesson writes it: no more decimals than the step has. */
function shown(value: number, step: number): string {
  const places = (String(step).split(".")[1] ?? "").length;
  return value.toFixed(places);
}

export function Estimate({
  min: minIn,
  max: maxIn,
  step: stepIn,
  unit,
  answer: answerIn,
  tolerance: toleranceIn,
  why,
  predict,
  children,
}: {
  id: string;
  min: number | string;
  max: number | string;
  step?: number | string;
  /** After each number ("m", "s", "km/h"). */
  unit?: string;
  answer: number | string;
  /** How far off still counts as right, either side. */
  tolerance: number | string;
  why?: string;
  predict?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const min = num(minIn, 0);
  const max = num(maxIn, 100);
  const step = num(stepIn, 1);
  const answer = num(answerIn, (min + max) / 2);
  const tolerance = num(toleranceIn, 0);
  const say = (v: number) => `${shown(v, step)}${unit ? ` ${unit}` : ""}`;
  // Where the slider starts: the middle, on a step.
  const start = Math.round((min + max) / 2 / step) * step;

  // The guess checked, for its score (a scale is judged by how far off).
  const checked = React.useRef<number | null>(null);
  const q = useQuestion<number>({
    block,
    why,
    predict,
    // One go: a guess is not tried again, the answer shows at once.
    choices: 2,
    ready: (a) => a !== null,
    judge: (guess) => {
      checked.current = guess;
      const off = Math.abs(guess - answer);
      if (predict) {
        return {
          right: true,
          message: `It is ${say(answer)}. You said ${say(guess)}.`,
        };
      }
      if (off <= tolerance) {
        return {
          right: true,
          message:
            off === 0
              ? `Exactly ${say(answer)}.`
              : `It is ${say(answer)}: you were ${say(off)} off.`,
        };
      }
      return {
        right: false,
        message: `It is ${say(answer)}. You said ${say(guess)}, ${say(off)} ${guess > answer ? "too many" : "too few"}.`,
      };
    },
    score: () => estimateScore(checked.current ?? start, answer, tolerance),
    reveal: <>It is {say(answer)}.</>,
  });

  const guess = q.answer;
  const judged = q.showAnswer || q.wrongShown;
  const value = guess ?? start;
  const at = (v: number) =>
    `${Math.min(100, Math.max(0, ((v - min) / (max - min || 1)) * 100))}%`;

  // The truth slides from the guess to its place, a frame after it shows.
  const [landed, setLanded] = React.useState(false);
  React.useEffect(() => {
    if (!judged) {
      setLanded(false);
      return;
    }
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => setLanded(true)),
    );
    return () => cancelAnimationFrame(raf);
  }, [judged]);
  const truthAt = landed || guess === null ? answer : guess;
  const close = guess !== null && Math.abs(guess - answer) <= tolerance;
  const lo = Math.min(value, truthAt);
  const hi = Math.max(value, truthAt);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="flex flex-col items-center gap-1">
        <span
          className={cn(
            "lt-heading tabular-nums",
            guess === null && !judged && "text-ink-3",
          )}
          aria-live="polite"
        >
          {guess === null ? (judged ? say(answer) : "?") : say(guess)}
        </span>
        <span className="lt-small text-ink-2">
          {guess !== null
            ? "Your guess"
            : judged
              ? "The answer"
              : "Drag to guess"}
        </span>
      </div>
      <div className="relative px-3">
        {judged ? (
          // The scale, judged: the right band, the gap, the two marks.
          <div className="relative flex min-h-11 items-center" aria-hidden>
            <div className="relative h-2.5 w-full rounded-full bg-paper-2">
              <span
                className="absolute inset-y-[-6px] rounded-sm bg-state-done-soft ring-1 ring-success-line/50"
                style={{
                  left: at(answer - tolerance),
                  width: `calc(${at(answer + tolerance)} - ${at(answer - tolerance)})`,
                }}
              />
              {guess === null ? null : (
                <span
                  className={cn(
                    "absolute inset-y-0 rounded-full transition-all duration-700 ease-out motion-reduce:transition-none",
                    close ? "bg-success/40" : "bg-danger/35",
                  )}
                  style={{
                    left: at(lo),
                    width: `calc(${at(hi)} - ${at(lo)})`,
                  }}
                />
              )}
              {guess === null ? null : (
                <span
                  className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-state-now bg-surface"
                  style={{ left: at(value) }}
                />
              )}
              <span
                className="absolute top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-success shadow-[0_3px_0_0_var(--color-green-lip)] transition-[left] duration-700 ease-out motion-reduce:transition-none"
                style={{ left: at(truthAt) }}
              />
            </div>
          </div>
        ) : (
          <Slider
            min={min}
            max={max}
            step={step}
            value={[value]}
            disabled={q.locked}
            thumbLabel="Your guess"
            valueText={say}
            onValueChange={([v]) => {
              if (v !== undefined) q.setAnswer(v);
            }}
          />
        )}
        <div className="lt-small mt-1 flex justify-between text-ink-3 tabular-nums">
          <span>{say(min)}</span>
          <span>{say(max)}</span>
        </div>
      </div>
      {judged ? (
        <div className="lt-small flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-ink-2">
          {guess === null ? null : (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-full border-2 border-state-now bg-surface" />
              You: {say(guess)}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-semibold text-success-strong">
            <span className="size-3 rounded-full bg-success" />
            Answer: {say(answer)}
          </span>
          {tolerance > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-4 rounded-sm bg-state-done-soft ring-1 ring-success-line/50" />
              Right within {say(tolerance)}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
