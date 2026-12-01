/**
 * `<FillBlank>`: a sentence with a gap (`<Blank />`) and word chips to fill
 * it. On a phone, chips beat typing: no keyboard over the lesson, no
 * spelling marked wrong.
 *
 *     <FillBlank id="formula" why="...">
 *       Stopping distance = thinking distance + <Blank /> distance.
 *       <Chip correct>braking</Chip>
 *       <Chip because="...">following</Chip>
 *     </FillBlank>
 */
import * as React from "react";

import { Button } from "~/components/ui/button";
import { pickScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { useBlock } from "../lesson-runtime";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { useQuestion } from "./use-question";

type ChipProps = {
  correct?: boolean;
  because?: string;
  children?: React.ReactNode;
};

/** A word for the gap (read by `<FillBlank>`). */
export function Chip(_: ChipProps) {
  return null;
}

const BlankContext = React.createContext<{
  text: React.ReactNode;
  tone: "empty" | "filled" | "right" | "wrong";
}>({ text: null, tone: "empty" });

/** The gap in a `<FillBlank>` sentence. */
export function Blank() {
  const { text, tone } = React.use(BlankContext);
  return (
    <span
      className={cn(
        "mx-1 inline-flex min-w-24 justify-center rounded-soft border-b-[3px] px-2 align-baseline",
        tone === "empty" && "border-ink-2/50 text-transparent",
        tone === "filled" && "border-state-now bg-state-now-soft text-ink",
        tone === "right" &&
          "border-success-line bg-success-soft text-success-strong",
        tone === "wrong" &&
          "dr-shake border-danger-line bg-danger-soft text-danger-strong",
      )}
    >
      {text ?? " "}
    </span>
  );
}

export function FillBlank({
  why,
  children,
}: {
  id: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const chips = partsOf(children, Chip);
  const sentence = promptOf(children, [Chip]);
  const rightAt = chips.findIndex((c) => c.props.correct);
  // Chips in a mixed order (the same on every phone); the answer is saved
  // by the chip's place in the lesson.
  const order = React.useMemo(
    () =>
      seededShuffle(
        Array.from({ length: chips.length }, (_, i) => i),
        block.id,
      ),
    [chips.length, block.id],
  );

  const q = useQuestion<number>({
    block,
    why,
    ready: (a) => a !== null,
    judge: (i) => ({
      right: Boolean(chips[i]?.props.correct),
      message: chips[i]?.props.because,
    }),
    score: (misses) => pickScore(chips.length, misses),
  });

  const shown = q.answer ?? (q.showAnswer && rightAt !== -1 ? rightAt : null);
  const tone =
    shown === null
      ? "empty"
      : q.phase === "wrong"
        ? "wrong"
        : q.showAnswer && shown === rightAt
          ? "right"
          : "filled";

  return (
    <div className="flex flex-col gap-5">
      <BlankContext
        value={{
          text: shown === null ? null : chips[shown]?.props.children,
          tone,
        }}
      >
        <Prompt>{sentence}</Prompt>
      </BlankContext>
      <div role="group" className="flex flex-wrap gap-2.5">
        {order.map((i) => (
          <Button
            key={i}
            type="button"
            variant="paper"
            aria-pressed={q.answer === i}
            disabled={q.locked}
            onClick={() => q.setAnswer(i)}
            className={cn(
              "h-11 border-2 px-4 text-[16px]",
              q.answer === i && "border-state-now bg-state-now-soft",
            )}
          >
            {chips[i]?.props.children}
          </Button>
        ))}
      </div>
    </div>
  );
}
