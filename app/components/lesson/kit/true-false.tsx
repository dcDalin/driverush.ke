/**
 * `<TrueFalse answer="false" why="...">A statement</TrueFalse>`: True or
 * False. `because` is the line shown with the answer, right or wrong.
 *
 * The statement is a lesson card (`deck.css`) on a card under it. Tap True
 * or False, press the arrow keys, or swipe the card towards the answer
 * below it (left True, right False): it leans that way as it is dragged,
 * takes that side's colour and name, and stays leaning to the side picked
 * until Check. Its own pointer handling and CSS, no library: TrueFalse is
 * in most lessons.
 */
import "./deck.css";
import "./true-false.css";

import * as React from "react";

import { trueFalseScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { AnswerButton, type AnswerState, Prompt } from "./parts";
import { useQuestion } from "./use-question";

/** Past this far (px), or flung, a drag picks the side it went to. */
const SWIPE_PX = 70;
const FLING = 0.55; // px per ms
/** How far a drag goes for the side's colour and name to show in full. */
const PULL_PX = 110;

export function TrueFalse({
  answer,
  why,
  because,
  children,
}: {
  id: string;
  answer: "true" | "false";
  why?: string;
  because?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const feel = useFeel();
  const truth = answer === "true";
  const q = useQuestion<boolean>({
    block,
    why,
    // True or false: a wrong answer shows the right one at once.
    choices: 2,
    ready: (a) => a !== null,
    judge: (picked) => ({ right: picked === truth, message: because }),
    score: trueFalseScore,
    explore: (
      <WhyAnswers
        answers={[true, false].map((value) => ({
          label: value ? "True" : "False",
          correct: value === truth,
          because: value === truth ? undefined : because,
        }))}
      />
    ),
  });

  const stateOf = (value: boolean): AnswerState => {
    const picked = q.answer === value;
    if (q.wrongShown && picked && value !== truth) return "wrong";
    if (q.showAnswer && value === truth) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(value) ? "ruled" : "idle";
  };
  const open = (value: boolean) => !q.locked && stateOf(value) !== "ruled";
  const pick = (value: boolean) => {
    if (!open(value)) return;
    feel("tap");
    q.setAnswer(value);
  };

  // The card's verdict once checked: right, or the wrong pick shaking.
  const verdict =
    q.wrongShown && q.answer !== null && q.answer !== truth
      ? "wrong"
      : q.showAnswer && (q.answer === truth || q.answer === null)
        ? "right"
        : null;
  // The side it leans to: the one picked, or the right one once shown.
  const lean =
    verdict === "right" ? truth : q.answer === null ? null : q.answer;

  // Dragging, by hand: the card follows the finger sideways (a vertical
  // move still scrolls the page, `touch-action: pan-y`).
  const card = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{
    id: number;
    x0: number;
    t0: number;
    dx: number;
  } | null>(null);
  const [held, setHeld] = React.useState(false);
  const setPull = (dx: number) => {
    const el = card.current;
    if (!el) return;
    el.style.setProperty("--tf-dx", String(dx));
    el.style.setProperty(
      "--tf-pull",
      String(Math.max(-1, Math.min(1, dx / PULL_PX))),
    );
  };
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (q.locked || e.button !== 0) return;
    drag.current = { id: e.pointerId, x0: e.clientX, t0: e.timeStamp, dx: 0 };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.x0;
    if (!held && Math.abs(d.dx) > 6) {
      setHeld(true);
      // Keep the drag when the finger leaves the card (a pointer the
      // browser has already let go cannot be held: nothing to keep).
      try {
        card.current?.setPointerCapture(e.pointerId);
      } catch {
        // Already released.
      }
    }
    if (held || Math.abs(d.dx) > 6) setPull(d.dx);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setHeld(false);
    const speed = d.dx / Math.max(1, e.timeStamp - d.t0);
    setPull(0);
    if (Math.abs(d.dx) > SWIPE_PX || Math.abs(speed) > FLING) {
      // Left is True, right is False: the buttons under it.
      pick(d.dx < 0);
    }
  };

  // Arrow keys: left True, right False, while this block is played.
  const { active } = block;
  React.useEffect(() => {
    if (!active || q.locked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [role='slider']")) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      pick(e.key === "ArrowLeft");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="tf-table deck-dealt relative">
        {/* The card under it: the statement is a card on a table. */}
        <span aria-hidden className="deck-card tf-under absolute inset-0" />
        <div
          ref={card}
          data-held={held || undefined}
          data-lean={lean === null ? undefined : lean ? "true" : "false"}
          data-matched={verdict === "right" ? "" : undefined}
          data-miss={verdict === "wrong" || undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={cn(
            "deck-card tf-card relative flex min-h-[10rem] flex-col items-center justify-center gap-3 overflow-hidden px-6 pt-10 pb-7 text-center select-none",
            !q.locked && "cursor-grab active:cursor-grabbing",
            verdict === "wrong" && "dr-shake",
          )}
        >
          <span aria-hidden className="deck-card-frame" />
          <span aria-hidden className="tf-wash tf-wash-true" />
          <span aria-hidden className="tf-wash tf-wash-false" />
          <span aria-hidden className="tf-stamp tf-stamp-true deck-stamp">
            True
          </span>
          <span aria-hidden className="tf-stamp tf-stamp-false deck-stamp">
            False
          </span>
          <p className="relative m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
            True or false?
          </p>
          <div className="relative">
            <Prompt>{children}</Prompt>
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="lt-small text-ink-2">
          {q.locked ? " " : "Swipe the card, or tap"}
        </span>
      </div>
      <div role="group" className="-mt-2 grid grid-cols-2 gap-3">
        {[true, false].map((value) => (
          <AnswerButton
            key={String(value)}
            state={stateOf(value)}
            disabled={q.locked}
            onClick={() => q.setAnswer(value)}
            className="justify-center text-center"
          >
            {value ? "True" : "False"}
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}
