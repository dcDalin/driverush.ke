/**
 * `<FillBlank>`: a sentence with a gap (`<Blank />`) and word chips to fill
 * it. On a phone, chips beat typing: no keyboard over the lesson, no
 * spelling marked wrong.
 *
 * The chips are lesson cards (`deck.css`), dealt in at first. Tap one, or
 * drag it (dnd-kit, as `<Order>`), and it goes into the gap, leaving its
 * outline in the row; tap or drag it out to take it back, or drop another
 * on it to swap. Every chip glides from where it was to where it lands
 * (`useGlide`). A chip tried and found wrong stays crossed out.
 *
 *     <FillBlank id="formula" why="...">
 *       Stopping distance = thinking distance + <Blank /> distance.
 *       <Chip correct>braking</Chip>
 *       <Chip because="...">following</Chip>
 *     </FillBlank>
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
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { pickScore } from "~/lib/lesson/score";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { BlankContext } from "./fill-blank-context";
import { Chip } from "./fill-blank-parts";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { Rich, textOf } from "./rich";
import { InAnswer } from "./term";
import { useGlide } from "./use-glide";
import { useQuestion } from "./use-question";

/** Where a chip is dropped: the gap, the row of chips, or nowhere. */
type Target = "gap" | "row" | null;

const chipId = (i: number) => `chip:${i}`;
const chipOf = (id: string | number) => Number(String(id).slice(5));
function targetOf(id: string | number | undefined): Target {
  return id === "gap" || id === "row" ? id : null;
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
  const feel = useFeel();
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
    explore: (
      <WhyAnswers
        title="Choose any word to see why."
        answers={chips.map((c) => ({
          label: c.props.children,
          correct: Boolean(c.props.correct),
          because: c.props.because,
        }))}
      />
    ),
  });

  const glideRoot = useGlide<HTMLDivElement>();
  // The row is dealt in once; a chip taken back just glides home.
  const [fresh] = React.useState(() => new Set(order));
  const free = (i: number) => !q.locked && !q.missed.includes(i);

  // Dragging: the chip in hand, and where it would go. The gap and the
  // row are drawn as if it were dropped there and then.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const [held, setHeld] = React.useState<number | null>(null);
  const [over, setOver] = React.useState<Target>(null);
  const answer = q.answer;
  const placedAs = (target: Target): number | null =>
    held === null || target === null
      ? answer
      : target === "gap"
        ? held
        : held === answer
          ? null
          : answer;
  const inGap =
    placedAs(over) ?? (q.showAnswer && rightAt !== -1 ? rightAt : null);

  const put = (next: number | null) => {
    if (next === answer) return;
    if (next !== null) fresh.delete(next);
    q.setAnswer(next);
  };
  // A drag ends with the chip's own click on the way: that click is the
  // drag's, not a tap.
  const justDragged = React.useRef(false);
  const tap = (fn: () => void) => () => {
    if (justDragged.current) return;
    feel("tap");
    fn();
  };
  const onDragStart = ({ active }: DragStartEvent) => {
    feel("tap");
    setHeld(chipOf(active.id));
    setOver(null);
  };
  const onDragOver = ({ over: target }: DragOverEvent) =>
    setOver(targetOf(target?.id));
  const onDragEnd = ({ over: target }: DragEndEvent) => {
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 60);
    const next = placedAs(targetOf(target?.id));
    setHeld(null);
    setOver(null);
    put(next);
  };
  const nameOf = (id: string | number | undefined) => {
    if (id === "gap") return "the gap";
    if (id === "row") return "the words";
    if (id === undefined) return "";
    return textOf(chips[chipOf(id)]?.props.children) || "a word";
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ over: target }) =>
      target ? `Over ${nameOf(target.id)}.` : "Not over the gap.",
    onDragEnd: ({ active, over: target }) =>
      target
        ? `Put ${nameOf(active.id)} in ${nameOf(target.id)}.`
        : `Put ${nameOf(active.id)} back.`,
    onDragCancel: ({ active }) => `Put ${nameOf(active.id)} back.`,
  };

  const face = (i: number) => (
    <InAnswer>
      <Rich>{chips[i]?.props.children}</Rich>
    </InAnswer>
  );
  const tone =
    q.phase === "wrong"
      ? "wrong"
      : q.showAnswer && inGap === rightAt
        ? "right"
        : "placed";

  const gap = (
    <Gap droppable={held !== null && !q.locked}>
      {inGap === null ? null : (
        <ChipCard
          chip={inGap}
          inline
          tone={held === null ? tone : "placed"}
          lifted={held === inGap}
          disabled={!free(inGap)}
          label={
            free(inGap)
              ? `${textOf(chips[inGap]?.props.children)}: take it back`
              : undefined
          }
          onClick={tap(() => put(null))}
        >
          {face(inGap)}
        </ChipCard>
      )}
    </Gap>
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      autoScroll={false}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Tap a word to put it in the gap, or tap the word in the gap to take it back.",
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
      <div ref={glideRoot} className="flex flex-col gap-5">
        <BlankContext value={gap}>
          <Prompt>{sentence}</Prompt>
        </BlankContext>
        <Row droppable={held !== null && !q.locked}>
          {order.map((i) =>
            i === inGap ? (
              // Its place in the row, while it is in the gap.
              <span
                key={i}
                aria-hidden
                className="lt-text inline-flex min-h-12 items-center rounded-[16px] border-2 border-dashed border-line px-4 text-transparent select-none"
              >
                {face(i)}
              </span>
            ) : (
              <ChipCard
                key={i}
                chip={i}
                lifted={held === i}
                disabled={!free(i)}
                crossed={q.missed.includes(i)}
                dealt={fresh.has(i)}
                deal={order.indexOf(i)}
                nudge
                onClick={tap(() => put(i))}
              >
                {face(i)}
              </ChipCard>
            ),
          )}
        </Row>
      </div>
      <DragOverlay
        dropAnimation={{
          duration: 240,
          easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
        }}
      >
        {held !== null ? (
          <div className="deck-card deck-card-sm deck-ghost deck-ghost-tilt lt-text relative flex size-full min-h-10 cursor-grabbing items-center justify-center px-4 py-2 font-semibold text-ink">
            <span aria-hidden className="deck-card-frame" />
            <span className="relative">{face(held)}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

/** The gap in the sentence: a line while empty, lit when a chip is over it. */
function Gap({
  droppable,
  children,
}: {
  droppable: boolean;
  children: React.ReactNode;
}) {
  const drop = useDroppable({ id: "gap", disabled: !droppable });
  const over = droppable && drop.isOver;
  return (
    <span
      ref={drop.setNodeRef}
      className={cn(
        "mx-1 rounded-t-[8px] transition-colors duration-150",
        children === null
          ? cn(
              // Empty: a line on the text's own baseline.
              "inline-block min-w-24 border-b-[3px] align-baseline",
              over
                ? "border-state-now bg-state-now-soft"
                : droppable
                  ? "border-state-now/70"
                  : "border-ink-2/50",
            )
          : "inline-flex align-middle",
      )}
    >
      {children ?? "\u00a0"}
    </span>
  );
}

/** The chips: a chip dragged back here leaves the gap. */
function Row({
  droppable,
  children,
}: {
  droppable: boolean;
  children: React.ReactNode;
}) {
  const drop = useDroppable({ id: "row", disabled: !droppable });
  return (
    <div
      ref={drop.setNodeRef}
      role="group"
      className={cn(
        "-m-1.5 flex flex-wrap gap-2.5 rounded-[18px] p-1.5 transition-colors duration-150",
        droppable && drop.isOver && "bg-state-now-soft/50",
      )}
    >
      {children}
    </div>
  );
}

/**
 * One chip: in the row, or in the gap (`inline`, sitting in the line of
 * the sentence). The same id in both, so a chip dragged out of the row is
 * still the one in hand when the gap draws it.
 */
function ChipCard({
  chip,
  inline = false,
  tone,
  lifted,
  disabled,
  crossed = false,
  dealt = false,
  deal = 0,
  nudge = false,
  label,
  onClick,
  children,
}: {
  chip: number;
  inline?: boolean;
  tone?: "placed" | "right" | "wrong";
  lifted: boolean;
  disabled: boolean;
  crossed?: boolean;
  dealt?: boolean;
  deal?: number;
  nudge?: boolean;
  label?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const drag = useDraggable({ id: chipId(chip), disabled });
  return (
    <Button
      ref={drag.setNodeRef}
      {...drag.listeners}
      {...drag.attributes}
      // dnd-kit marks the chip in hand pressed; it is a button, not a
      // toggle.
      aria-pressed={undefined}
      type="button"
      variant="paper"
      disabled={disabled}
      aria-label={label}
      data-step={chip}
      data-nudge-target={nudge && !disabled ? "" : undefined}
      data-placed={tone === "placed" || undefined}
      data-matched={tone === "right" ? "" : undefined}
      data-wrong={tone === "wrong" || undefined}
      data-lifted={lifted || undefined}
      data-crossed={crossed || undefined}
      style={
        {
          "--deck-i": deal,
          "--deck-hue": tone === "right" ? "var(--success)" : undefined,
        } as React.CSSProperties
      }
      onClick={onClick}
      className={cn(
        // `touch-none`: on a phone a finger on a chip drags it, not the page.
        "deck-card deck-card-sm lt-text relative touch-none border-0 font-semibold whitespace-normal text-ink select-none disabled:opacity-100",
        inline
          ? "h-auto min-h-0 rounded-[12px] px-3 py-1 align-middle"
          : "lesson-press h-auto min-h-12 px-4",
        !disabled && "cursor-grab active:cursor-grabbing",
        dealt && "deck-dealt",
        tone === "right" && "text-success-strong",
        tone === "wrong" && "dr-shake text-danger-strong",
        crossed && "text-ink-2 line-through decoration-danger-line",
      )}
    >
      <span aria-hidden className="deck-card-frame" />
      <span className="relative">{children}</span>
    </Button>
  );
}
