/**
 * Pieces every templated block shares: splitting a block's children into
 * its parts (options, cards) and its prompt, the answer button with its
 * states, and the prompt's type.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon, CloseIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { useFeel } from "../feel";
import { askLayout, isPicture, Rich } from "./rich";
import { InAnswer } from "./term";

/** The children that are `part` elements, with their props. */
export function partsOf<P>(
  children: React.ReactNode,
  part: React.ComponentType<P>,
): React.ReactElement<P>[] {
  return React.Children.toArray(children).filter(
    (c): c is React.ReactElement<P> =>
      React.isValidElement(c) && c.type === part,
  );
}

/** Everything that is not one of the parts: the block's prompt. */
export function promptOf(
  children: React.ReactNode,
  parts: readonly React.ComponentType<never>[],
): React.ReactNode[] {
  return React.Children.toArray(children).filter(
    (c) =>
      !(
        React.isValidElement(c) &&
        parts.includes(c.type as React.ComponentType<never>)
      ),
  );
}

/**
 * A question's words: its situation in reading type, its ask in the
 * question's, the words that matter marked (`rich.tsx`).
 */
export function Prompt({ children }: { children?: React.ReactNode }) {
  if (React.Children.count(children) === 0) return null;
  return (
    <div className="lesson-prose lt-prompt text-ink">
      <Rich>{askLayout(children)}</Rich>
    </div>
  );
}

export type AnswerState =
  | "idle"
  | "picked"
  | "right"
  | "wrong"
  | "missed"
  /** Tried before and found wrong: crossed out, not to be picked again. */
  | "ruled";

/**
 * One answer the learner can pick: picked (blue), right (green), a wrong
 * pick (red), the right one they did not pick, shown after (green line), or
 * one tried before and found wrong (crossed out).
 */
export function AnswerButton({
  state,
  onClick,
  disabled,
  children,
  className,
  tile = false,
}: {
  state: AnswerState;
  onClick: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
  className?: string;
  /**
   * A short answer in a grid of several across (the lane ways): its words
   * centred and given the whole width, the tick or cross on the corner as a
   * picture's, the letter in the corner on a computer and none on a phone,
   * where no keyboard picks it and the room is wanted for the words.
   */
  tile?: boolean;
}) {
  const feel = useFeel();
  // A picture for an answer (a sign, a line): centred, and its tick or
  // cross sits on the corner, outside the art, so the art never moves or
  // hides under it.
  // A picture has no words of its own ("**MUST NOT**" is words, not one).
  const picture = isPicture(children);
  // A picture or a tile: centred, its mark on the corner.
  const corner = picture || tile;
  const mark =
    state === "right" ? (
      <Icon icon={CheckIcon} size={corner ? 15 : 18} />
    ) : state === "wrong" || state === "ruled" ? (
      <Icon icon={CloseIcon} size={corner ? 14 : 18} />
    ) : null;
  return (
    <Button
      type="button"
      variant="paper"
      data-answer={state}
      aria-pressed={
        state === "picked" || state === "right" || state === "wrong"
      }
      disabled={disabled || state === "ruled"}
      onClick={() => {
        feel("tap");
        onClick();
      }}
      className={cn(
        // A tile: raised on its edge, which takes each state's darker shade.
        "lt-tile h-auto w-full justify-start gap-3 border-2 bg-tile px-4 py-2.5 text-left leading-snug font-medium whitespace-normal lip-tile hover:bg-tile-hover disabled:opacity-100",
        state === "ruled" &&
          "border-danger-line/60 bg-transparent text-ink-2 line-through decoration-danger-line shadow-none",
        state === "picked" &&
          "border-state-now bg-tile-picked lip-tile-picked hover:bg-tile-picked",
        // How each state moves is `lesson-play.css`, by `data-answer`.
        state === "right" &&
          "border-success-line bg-tile-right text-success-strong lip-tile-right hover:bg-tile-right",
        state === "wrong" &&
          "border-danger-line bg-tile-wrong text-danger-strong lip-tile-wrong hover:bg-tile-wrong",
        state === "missed" && "border-dashed border-success-line",
        corner && "relative justify-center px-3",
        className,
      )}
    >
      {corner ? (
        <>
          {/* Its letter (A, B, C…: `lesson-type.css` counts them). */}
          <span
            aria-hidden
            className={cn(
              "lt-key absolute top-1.5 left-1.5",
              tile && "lt-key-tile",
            )}
          />
          <span className="flex min-w-0 flex-1 items-center justify-center">
            <InAnswer>{children}</InAnswer>
          </span>
          {mark ? (
            <span
              className={cn(
                // On the button's corner, over its border: off the art.
                "absolute -top-2.5 -right-2.5 grid size-6 place-items-center rounded-full ring-2 ring-paper",
                state === "right" && "bg-success text-success-foreground",
                state === "wrong" && "bg-danger text-danger-foreground",
                state === "ruled" &&
                  "border border-danger-line bg-paper text-danger-strong",
              )}
            >
              {mark}
            </span>
          ) : null}
        </>
      ) : (
        <>
          <span aria-hidden className="lt-key" />
          <span className="min-w-0 flex-1">
            <InAnswer>
              <Rich>{children}</Rich>
            </InAnswer>
          </span>
          {/* The tick or cross has its room from the start: one coming in
              must not narrow the words, wrap them and push the answers
              below down under a thumb. */}
          {mark ?? <span aria-hidden className="size-[18px] shrink-0" />}
        </>
      )}
    </Button>
  );
}

/**
 * Try again keeps the right picks of a several-answer question: only the
 * wrong ones come off, so the learner fixes the mistake, not the lot.
 */
export function useKeepRightPicks(
  q: {
    phase: string;
    answer: number[] | null;
    setAnswer: (a: number[] | null) => void;
  },
  isRight: (i: number) => boolean,
  on: boolean,
) {
  const kept = React.useRef<number[] | null>(null);
  const { phase, answer, setAnswer } = q;
  const right = React.useRef(isRight);
  React.useLayoutEffect(() => {
    right.current = isRight;
  });
  React.useEffect(() => {
    if (!on) return;
    if (phase === "wrong" && answer) {
      kept.current = answer.filter((i) => right.current(i));
    }
    if (phase === "answering" && answer === null && kept.current) {
      const keep = kept.current;
      kept.current = null;
      if (keep.length > 0) setAnswer(keep);
    }
  }, [on, phase, answer, setAnswer]);
}

/** A stable shuffle (same order on the server and the phone). */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    const j = ((h ^= h >>> 16) >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
