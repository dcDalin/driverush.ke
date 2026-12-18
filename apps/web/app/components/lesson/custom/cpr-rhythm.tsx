/**
 * `<CprRhythm id skills why>Push to the rhythm...</CprRhythm>`: chest
 * compressions as taps. The learner taps the chest 30 times; the rate is
 * worked out from the gaps between taps, and right is 100 to 120 a minute
 * (RCUK 2025, ILCOR 2025). `predict` makes it a guided try: the rhythm
 * beats on screen to push along with, and it is not scored.
 */
import "./scenes.css";

import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { trueFalseScore } from "~/lib/lesson/score";

import { feel } from "../feel";
import { Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";

export const CPR_RATE = { min: 100, max: 120 } as const;
export const COMPRESSIONS = 30;

/**
 * The rate of a run of taps (a minute's worth at the median gap, so one
 * stumble does not spoil it), and the share of gaps inside the range.
 */
export function cprRate(taps: readonly number[]): {
  rate: number;
  steady: number;
} {
  const gaps = taps.slice(1).map((t, i) => t - taps[i]!);
  if (gaps.length === 0) return { rate: 0, steady: 0 };
  const sorted = [...gaps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  const inRange = gaps.filter(
    (g) => g >= 60000 / CPR_RATE.max - 40 && g <= 60000 / CPR_RATE.min + 40,
  ).length;
  return {
    rate: Math.round(60000 / Math.max(median, 1)),
    steady: inRange / gaps.length,
  };
}

export function CprRhythm({
  predict: guide,
  why,
  children,
}: {
  id: string;
  /** A guided try: the rhythm beats on screen, and it is not scored. */
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [taps, setTaps] = React.useState<number[]>([]);
  const [pressed, setPressed] = React.useState(false);
  const q = useQuestion<{ rate: number; steady: number }>({
    block,
    why,
    predict: guide,
    choices: 2,
    ready: (a) => a !== null,
    judge: (a) => {
      const inside = a.rate >= CPR_RATE.min && a.rate <= CPR_RATE.max;
      return {
        right: inside,
        message: inside
          ? `${a.rate} a minute: that is the rhythm. Keep it up until help takes over.`
          : a.rate < CPR_RATE.min
            ? `${a.rate} a minute: too slow. Push faster, about two a second.`
            : `${a.rate} a minute: too fast. The chest needs time to rise between pushes.`,
      };
    },
    score: trueFalseScore,
  });

  // A fresh go after Try again.
  React.useEffect(() => {
    if (q.phase === "answering" && q.answer === null) setTaps([]);
  }, [q.phase, q.answer]);

  const done = taps.length >= COMPRESSIONS;
  const push = () => {
    if (q.locked || done) return;
    const now = performance.now();
    const next = [...taps, now];
    setTaps(next);
    setPressed(true);
    window.setTimeout(() => setPressed(false), 90);
    feel("tap", block.sound);
    if (next.length >= COMPRESSIONS) q.setAnswer(cprRate(next));
  };
  const live = taps.length >= 4 ? cprRate(taps.slice(-8)).rate : null;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="flex flex-col items-center gap-3 rounded-soft border border-line bg-paper-2 p-5">
        {guide && !q.locked ? <Beat /> : null}
        <Button
          type="button"
          variant="paper"
          onPointerDown={(e) => {
            e.preventDefault();
            push();
          }}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              push();
            }
          }}
          disabled={q.locked || done}
          aria-label={`Push on the chest. ${taps.length} of ${COMPRESSIONS}.`}
          className={cn(
            "size-40 touch-manipulation flex-col rounded-full! border-4 border-ink/20 shadow-md transition-transform duration-75 select-none",
            pressed && "scale-90 shadow-sm",
          )}
        >
          <span className="font-display text-[40px] leading-none">
            {taps.length}
          </span>
          <span className="text-[13px] text-ink-2">of {COMPRESSIONS}</span>
        </Button>
        <p className="m-0 min-h-5 text-[14px] font-semibold text-ink-2">
          {live === null
            ? "Tap the chest, in a steady rhythm."
            : `About ${live} a minute`}
        </p>
        {taps.length > 0 && !done && !q.locked ? (
          <Button size="sm" variant="ghost" onClick={() => setTaps([])}>
            Start again
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** A pulse at 110 a minute, to tap along with. */
function Beat() {
  return (
    <span
      aria-hidden
      className="cpr-beat size-4 rounded-full bg-danger"
      style={{ animationDuration: `${60000 / 110}ms` }}
    />
  );
}
