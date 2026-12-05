/**
 * `<Order>`: put the steps in order. Steps are written in the right order
 * and shown shuffled; the learner taps them into place (tap a placed one, it
 * wears an ×, to take it back), then Check. The steps still to place keep
 * their order. The answer is kept by slot: a step taken back leaves its
 * slot empty, and the next goes in the first empty one. A miss marks the
 * first step out of place and says its `because`; Try again keeps every
 * step that is in its right slot, wherever it is.
 *
 * Or drag them (dnd-kit, as `<Match>`): from the pool into a place, from
 * one place to another, or back to the pool. Dropped on a step, a card
 * takes its place and the steps make room. While a card is in hand the
 * others are drawn where they would go, so they move aside as it passes.
 *
 * The steps are lesson cards (`deck.css`): dealt into the pool at first,
 * and every one glides from where it was to where it lands (the browser's
 * own animations, `useGlide`). Fetched only by a lesson that uses it
 * (`lazy-blocks.tsx`); `<Step>` itself is in `step.tsx`.
 *
 *     <Order id="looks" why="...">
 *       At a STOP line, in what order do you look?
 *       <Step>Right</Step>
 *       <Step because="...">Left</Step>
 *     </Order>
 */
import "./deck.css";

import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { CloseIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { moveTo, type Slots, type Target } from "~/lib/lesson/order-move";
import { itemsScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { Rich, textOf } from "./rich";
import { Step } from "./step";
import { InAnswer } from "./term";
import { useQuestion } from "./use-question";

/** Where the order first goes wrong, or -1 when it is right. */
function firstWrong(seq: Slots): number {
  return seq.findIndex((v, i) => v !== i);
}

/** An answer as one slot per step (one saved as a plain list included). */
function slotsOf(answer: Slots | null, size: number): Slots {
  return Array.from({ length: size }, (_, i) => answer?.[i] ?? null);
}

/**
 * Every step's card (`data-step`) glides from where it was drawn last to
 * where it is now: from the pool into its slot, back again, or along as
 * the pool closes up. Places are kept from the block's own corner, so
 * scrolling the page moves nothing.
 */
function useGlide<T extends HTMLElement>() {
  const root = React.useRef<T>(null);
  const last = React.useRef(new Map<string, DOMRect>());
  React.useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const origin = box.getBoundingClientRect();
    const next = new Map<string, DOMRect>();
    for (const el of box.querySelectorAll<HTMLElement>("[data-step]")) {
      // Caught mid-glide: it starts again from where it shows now.
      const moving = el.getAnimations().filter((a) => a.id === "glide");
      const seen = moving.length ? el.getBoundingClientRect() : null;
      for (const a of moving) a.cancel();
      const r = el.getBoundingClientRect();
      const now = new DOMRect(
        r.left - origin.left,
        r.top - origin.top,
        r.width,
        r.height,
      );
      const key = el.dataset.step ?? "";
      next.set(key, now);
      const was = seen
        ? new DOMRect(
            seen.left - origin.left,
            seen.top - origin.top,
            seen.width,
            seen.height,
          )
        : last.current.get(key);
      if (!was || still) continue;
      const dx = was.x + was.width / 2 - (now.x + now.width / 2);
      const dy = was.y + was.height / 2 - (now.y + now.height / 2);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      // A card that changes size keeps its shape: it grows or shrinks as
      // a whole, never stretched.
      const s = Math.min(1, Math.max(0.55, was.width / now.width));
      const far = Math.hypot(dx, dy) > 48;
      const glide = el.animate(
        far
          ? [
              { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
              {
                transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 14}px) scale(1.04) rotate(${dx > 0 ? -2 : 2}deg)`,
                offset: 0.45,
              },
              { transform: "none" },
            ]
          : [
              { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
              { transform: "none" },
            ],
        {
          duration: far ? 420 : 280,
          easing: far
            ? "cubic-bezier(0.3, 0.7, 0.3, 1)"
            : "cubic-bezier(0.34, 1.3, 0.64, 1)",
        },
      );
      glide.id = "glide";
    }
    last.current = next;
  });
  return root;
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

  // Try again clears the answer, then puts back the steps it keeps (the
  // effect above): they are drawn kept from the first, so nothing goes to
  // the pool and back.
  const drawn = q.answer ?? (q.phase === "answering" ? kept.current : null);
  const seq: Slots = q.showAnswer
    ? steps.map((_, i) => i)
    : slotsOf(drawn, steps.length);
  const glideRoot = useGlide<HTMLDivElement>();
  // The pool is dealt in once; a step taken back just glides home.
  const fresh = React.useRef(new Set(pool));

  // Dragging (dnd-kit): the step in hand, and where it would go. The cards
  // are drawn where they would be if it were dropped there and then, so
  // the others make room as it moves, each gliding (`useGlide`).
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const [held, setHeld] = React.useState<number | null>(null);
  const [over, setOver] = React.useState<Target>(null);
  const shown = held === null ? seq : moveTo(seq, held, over);
  const wrongAt = q.phase === "wrong" ? firstWrong(seq) : -1;
  const placed = new Set(shown.filter((v): v is number => v !== null));
  const left = pool.filter((i) => !placed.has(i));

  const commit = (next: Slots) => {
    if (next.every((v, i) => v === seq[i])) return;
    for (const v of next) if (v !== null) fresh.current.delete(v);
    q.setAnswer(next);
  };
  // A drag ends with the card's own click on the way: that click is the
  // drag's, not a tap.
  const justDragged = React.useRef(false);
  const tapped = (fn: () => void) => () => {
    if (justDragged.current) return;
    feel("tap");
    fn();
  };
  const onDragStart = ({ active }: DragStartEvent) => {
    feel("tap");
    setHeld(stepOf(active.id));
    setOver(null);
  };
  const onDragOver = ({ over: target }: DragOverEvent) =>
    setOver(targetOf(target?.id));
  const onDragEnd = ({ active, over: target }: DragEndEvent) => {
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 60);
    const step = stepOf(active.id);
    setHeld(null);
    setOver(null);
    commit(moveTo(seq, step, targetOf(target?.id)));
  };
  const nameOf = (id: string | number | undefined) => {
    if (id === undefined) return "";
    const t = String(id);
    if (t === "pool") return "the steps to place";
    if (t.startsWith("slot:")) return `place ${Number(t.slice(5)) + 1}`;
    return textOf(steps[stepOf(t)]?.props.children) || "a step";
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ over: target }) =>
      target ? `Over ${nameOf(target.id)}.` : "Not over a place.",
    onDragEnd: ({ active, over: target }) =>
      target
        ? `Put ${nameOf(active.id)} in ${nameOf(target.id)}.`
        : `Put ${nameOf(active.id)} back.`,
    onDragCancel: ({ active }) => `Put ${nameOf(active.id)} back.`,
  };

  const face = (i: number) => (
    <InAnswer>
      <Rich>{steps[i]?.props.children}</Rich>
    </InAnswer>
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Tap a step to put it in the next place, or tap a placed step to take it back.",
        },
      }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setHeld(null);
        setOver(null);
      }}
    >
      <div ref={glideRoot} className="flex flex-col gap-4">
        <Prompt>{prompt}</Prompt>
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {steps.map((_, slot) => {
            const at = shown[slot];
            const step =
              at === undefined || at === null ? undefined : steps[at];
            // Settled in its slot: the answer shown, or right where it is
            // after a miss.
            const right =
              held === null &&
              (q.showAnswer || (q.phase === "wrong" && at === slot));
            return (
              <SlotRow
                key={slot}
                slot={slot}
                filled={step !== undefined}
                droppable={!q.locked && held !== null}
              >
                {step && at !== null && at !== undefined ? (
                  <StepCard
                    step={at}
                    disabled={q.locked}
                    lifted={held === at}
                    right={right}
                    wrong={held === null && slot === wrongAt}
                    label={
                      q.locked
                        ? undefined
                        : `${textOf(step.props.children) || `Step ${slot + 1}`}: take it back`
                    }
                    onClick={tapped(() =>
                      commit(seq.map((v) => (v === at ? null : v))),
                    )}
                    className={cn(
                      "lt-text min-h-12 flex-1 justify-between gap-3 px-4 py-3",
                      q.showAnswer && "text-success-strong",
                      held === null &&
                        slot === wrongAt &&
                        "dr-shake text-danger-strong",
                    )}
                    end={
                      q.locked ? null : (
                        <Icon
                          icon={CloseIcon}
                          size={16}
                          className="relative shrink-0 text-ink-3"
                        />
                      )
                    }
                  >
                    {face(at)}
                  </StepCard>
                ) : null}
              </SlotRow>
            );
          })}
        </ol>
        {/* The steps still to place, packed (no gaps). With all placed, a
            line of the same height keeps Check from jumping up. */}
        {!q.showAnswer ? (
          <Pool droppable={!q.locked && held !== null}>
            {left.length === 0 ? (
              <p className="m-0 self-center text-[14.5px] text-ink-2">
                All placed. Tap or drag a step to take it back.
              </p>
            ) : (
              left.map((i) => (
                <StepCard
                  key={i}
                  step={i}
                  disabled={q.locked}
                  lifted={held === i}
                  nudge
                  dealt={fresh.current.has(i)}
                  deal={pool.indexOf(i)}
                  onClick={tapped(() => {
                    const next = [...seq];
                    const free = next.indexOf(null);
                    if (free === -1) return;
                    next[free] = i;
                    commit(next);
                  })}
                  // A step is never struck out: one in the wrong place is
                  // still a step of the order. The slot it was wrong in is
                  // what the answer marks (red, above).
                  className={cn(
                    "lesson-press lt-text min-h-12 max-w-full px-4 py-2.5",
                    q.locked && "opacity-60",
                  )}
                >
                  {face(i)}
                </StepCard>
              ))
            )}
          </Pool>
        ) : null}
      </div>
      <DragOverlay
        dropAnimation={{
          duration: 240,
          easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
        }}
      >
        {held !== null ? (
          <div className="deck-card deck-card-sm deck-ghost deck-ghost-tilt lt-text relative flex size-full min-h-12 cursor-grabbing items-center px-4 py-3 text-left font-semibold text-ink">
            <span aria-hidden className="deck-card-frame" />
            <span className="relative">{face(held)}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

const stepId = (step: number) => `step:${step}`;
function stepOf(id: string | number): number {
  return Number(String(id).slice(5));
}
function targetOf(id: string | number | undefined): Target {
  if (id === undefined) return null;
  const t = String(id);
  if (t === "pool") return "pool";
  return t.startsWith("slot:") ? Number(t.slice(5)) : null;
}

/** One place in the order: its number, and the step in it or a gap. */
function SlotRow({
  slot,
  filled,
  droppable,
  children,
}: {
  slot: number;
  filled: boolean;
  droppable: boolean;
  children: React.ReactNode;
}) {
  const drop = useDroppable({ id: `slot:${slot}`, disabled: !droppable });
  const over = droppable && drop.isOver;
  return (
    <li ref={drop.setNodeRef} className="flex items-center gap-3">
      <span
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold transition-colors duration-200",
          filled ? "bg-ink text-paper" : "bg-paper-2 text-ink-2",
        )}
      >
        {slot + 1}
      </span>
      {filled ? (
        children
      ) : (
        <span
          className={cn(
            "h-12 flex-1 rounded-[16px] border-2 border-dashed transition-colors duration-150",
            over ? "border-state-now bg-state-now-soft" : "border-line",
          )}
        />
      )}
    </li>
  );
}

/** The steps still to place: a step dragged here goes back. */
function Pool({
  droppable,
  children,
}: {
  droppable: boolean;
  children: React.ReactNode;
}) {
  const drop = useDroppable({ id: "pool", disabled: !droppable });
  return (
    <div
      ref={drop.setNodeRef}
      role="group"
      aria-label="Steps to place"
      className={cn(
        "flex min-h-[4.25rem] flex-wrap content-start gap-2.5 rounded-b-[16px] border-t border-line pt-4 transition-colors duration-150",
        droppable && drop.isOver && "border-state-now bg-state-now-soft/40",
      )}
    >
      {children}
    </div>
  );
}

/**
 * One step's card, in a place or in the pool: tapped, or dragged (the
 * same id in both, so a card dragged out of the pool is still the one in
 * hand when the order draws it in a place).
 */
function StepCard({
  step,
  disabled,
  lifted,
  right = false,
  wrong = false,
  nudge = false,
  dealt = false,
  deal = 0,
  label,
  onClick,
  className,
  end,
  children,
}: {
  step: number;
  disabled: boolean;
  /** In hand: what stays here is its place, faded. */
  lifted: boolean;
  right?: boolean;
  wrong?: boolean;
  nudge?: boolean;
  dealt?: boolean;
  deal?: number;
  label?: string;
  onClick: () => void;
  className?: string;
  end?: React.ReactNode;
  children: React.ReactNode;
}) {
  const drag = useDraggable({ id: stepId(step), disabled });
  return (
    <Button
      ref={drag.setNodeRef}
      {...drag.listeners}
      {...drag.attributes}
      // dnd-kit marks the card in hand pressed; here that would draw its
      // faded place as picked. It is a button, not a toggle.
      aria-pressed={undefined}
      type="button"
      variant="paper"
      disabled={disabled}
      data-step={step}
      data-nudge-target={nudge ? "" : undefined}
      data-matched={right ? "" : undefined}
      data-wrong={wrong || undefined}
      data-lifted={lifted || undefined}
      aria-label={label}
      onClick={onClick}
      style={
        {
          "--deck-i": deal,
          "--deck-hue": right ? "var(--success)" : undefined,
        } as React.CSSProperties
      }
      className={cn(
        // `touch-none`: on a phone a finger on a card drags it, not the page.
        "deck-card deck-card-sm relative h-auto min-w-0 shrink touch-none border-0 text-left whitespace-normal text-ink select-none disabled:opacity-100",
        !disabled && "cursor-grab active:cursor-grabbing",
        dealt && "deck-dealt",
        className,
      )}
    >
      <span aria-hidden className="deck-card-frame" />
      <span className="relative min-w-0">{children}</span>
      {end}
    </Button>
  );
}
