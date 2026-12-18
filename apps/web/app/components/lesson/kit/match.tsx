/**
 * `<Match>`: two columns to pair up (Gonasi's matching game). Tap a card on
 * either side, then its partner on the other. A right pair locks in, both
 * cards in a colour of their own, and an arrow in that colour draws from
 * one to the other (`match.css`); a wrong one flashes a red line, shakes
 * both, counts a mistake, and that pairing is ruled out from then on
 * (dashed, while its partner is in hand). Done when every
 * pair is matched. Both columns are mixed with the block's id as the seed,
 * so every phone shows the same order.
 *
 *     <Match id="sign-meanings" why="..." skills="sign-shapes">
 *       Match each sign to what it tells you.
 *       <Pair leftSign="give-way" right="Give way to traffic on the main road" />
 *       <Pair left="Red circle" right="An order you must obey" />
 *     </Match>
 */
import "./deck.css";
import "./match.css";

import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  type Modifier,
  PointerSensor,
  pointerWithin,
  useDndMonitor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { itemsScore } from "~/lib/lesson/score";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { whyWith } from "../why";
import { Pair } from "./pair";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { richText } from "./rich";
import { SignArt } from "./sign-art";
import { InAnswer } from "./term";
import { cue } from "./use-question";

/**
 * Each matched pair's colour, from the house voices (Gonasi gave each pair
 * one too): the cards (`--deck-hue`, `deck.css`), their dots, the link
 * between them and the pip in the count. No red (a wrong pair), and blue last (the card in hand is
 * blue). Written out whole so the classes are built.
 */
const PAIR_COLOURS = [
  {
    hue: "var(--magenta)",
    port: "border-magenta bg-magenta",
    line: "text-magenta",
  },
  {
    hue: "var(--amber)",
    port: "border-amber bg-amber",
    line: "text-amber",
  },
  {
    hue: "var(--route-cyan)",
    port: "border-route-cyan bg-route-cyan",
    line: "text-route-cyan",
  },
  {
    hue: "var(--kenya-green)",
    port: "border-kenya-green bg-kenya-green",
    line: "text-kenya-green",
  },
  {
    hue: "var(--olive)",
    port: "border-olive bg-olive",
    line: "text-olive",
  },
  {
    hue: "var(--plate-blue)",
    port: "border-plate-blue bg-plate-blue",
    line: "text-plate-blue",
  },
] as const;

/** Where a card sits in the board, from `offset*` (so a shake moves nothing). */
type Box = { x: number; y: number; w: number; h: number };

/**
 * The link from a left card's dot to a right card's: a curve leaving and
 * arriving level, so the arrowhead at its end always points right. The
 * line stops short of the tip so its round end never shows past it.
 */
function linkPath(from: Box, to: Box) {
  const x1 = from.x + from.w + 1;
  const y1 = from.y + from.h / 2;
  // The tip stops at the edge of the right card's dot and its ring.
  const tip = to.x - 11;
  const y2 = to.y + to.h / 2;
  const end = tip - 5;
  const bend = Math.max(8, (end - x1) * 0.65);
  return {
    line: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${end - bend} ${y2}, ${end} ${y2}`,
    head: `M ${tip - 7} ${y2 - 4.5} L ${tip} ${y2} L ${tip - 7} ${y2 + 4.5} Z`,
  };
}

type MatchState = {
  /** Pairs matched, in the order they were. */
  matched: number[];
  mistakes: number;
  /** Pairings tried and found wrong: `left-right`, by pair index. */
  tried: string[];
};

type Side = "left" | "right";
type Pick = { side: Side; pair: number } | null;

/**
 * The lifted card rides above the finger, so neither the finger nor the
 * card hides the card it is about to be dropped on.
 */
const aboveTheFinger: Modifier = ({ transform, activeNodeRect }) => ({
  ...transform,
  y: transform.y - (activeNodeRect?.height ?? 0) * 0.75,
});

/** A card's id for dragging and dropping: `left:2`. */
const cardId = (side: Side, pair: number) => `${side}:${pair}`;
function cardOf(id: string | number): { side: Side; pair: number } {
  const [side, pair] = String(id).split(":");
  return { side: side === "right" ? "right" : "left", pair: Number(pair) };
}

export function Match({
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
  const pairs = partsOf(children, Pair);
  const prompt = promptOf(children, [Pair]);
  const [state, setState] = React.useState<MatchState>(
    () =>
      (block.savedState as MatchState | undefined) ?? {
        matched: [],
        mistakes: 0,
        tried: [],
      },
  );
  const [pick, setPick] = React.useState<Pick>(null);
  // The last wrong pairing, shaking: a new key each time.
  const [shake, setShake] = React.useState<{
    left: number;
    right: number;
    n: number;
  } | null>(null);
  // The shake is over in a moment; the crossed-out pairing says the rest.
  React.useEffect(() => {
    if (!shake) return;
    const t = window.setTimeout(() => setShake(null), 700);
    return () => window.clearTimeout(t);
  }, [shake]);
  const indices = React.useMemo(
    () => pairs.map((_, i) => i),
    [pairs.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const lefts = React.useMemo(
    () => seededShuffle(indices, `${id}:left`),
    [indices, id],
  );
  const rights = React.useMemo(() => {
    const mixed = seededShuffle(indices, `${id}:right`);
    // Never a row already lined up with its partner, where it can be helped.
    return mixed.every((p, i) => p === lefts[i]) && mixed.length > 1
      ? [...mixed.slice(1), mixed[0]!]
      : mixed;
  }, [indices, id, lefts]);

  const all = block.settled || state.matched.length >= pairs.length;
  const { active, result, complete, setFooter, save, sound } = block;

  React.useEffect(() => {
    if (!active || result) return;
    if (state.matched.length >= pairs.length) {
      complete(
        {
          score: itemsScore(pairs.length, state.mistakes),
          tries: 1 + state.mistakes,
          revealed: false,
        },
        {
          tone:
            state.mistakes === 0 ? "right" : block.test ? "wrong" : "neutral",
          title:
            state.mistakes === 0 ? "All matched, first time." : "All matched.",
          message:
            state.mistakes === 0
              ? undefined
              : `${state.mistakes} wrong ${state.mistakes === 1 ? "pair" : "pairs"} on the way.`,
          why: block.test ? undefined : whyWith(why),
        },
      );
    } else {
      setFooter({
        tone: "neutral",
        message: `${state.matched.length} of ${pairs.length} matched`,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, state, pairs.length, complete, setFooter, why]);

  /** Tries a left card with a right one: a pair, or a mistake. */
  const link = (left: number, right: number) => {
    setPick(null);
    let next: MatchState;
    if (left === right) {
      cue(sound, "correct");
      next = { ...state, matched: [...state.matched, left] };
    } else {
      cue(sound, "wrong");
      setShake({ left, right, n: state.mistakes + 1 });
      next = {
        ...state,
        mistakes: state.mistakes + 1,
        tried: [...state.tried, `${left}-${right}`],
      };
    }
    setState(next);
    save(next);
  };

  // A drag ends with the button's own click on the way: that click is the
  // drag's, not a tap.
  const justDragged = React.useRef(false);
  const tap = (side: Side, pair: number) => {
    if (justDragged.current) return;
    if (!active || state.matched.includes(pair)) return;
    feel("tap");
    if (!pick || pick.side === side) {
      setPick(
        pick?.side === side && pick.pair === pair ? null : { side, pair },
      );
      return;
    }
    link(
      side === "left" ? pair : pick.pair,
      side === "right" ? pair : pick.pair,
    );
  };

  // Drag a card onto its partner (dnd-kit): the card dragged is the card
  // in hand, so the dots, the ruled-out cards and the hint all follow it.
  // A small move starts a drag; less is a tap.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const [dragging, setDragging] = React.useState<Pick>(null);
  const onDragStart = ({ active: card }: DragStartEvent) => {
    const from = cardOf(card.id);
    feel("tap");
    setDragging(from);
    setPick(from);
  };
  const onDragEnd = ({ active: card, over }: DragEndEvent) => {
    setDragging(null);
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 60);
    const from = cardOf(card.id);
    const to = over ? cardOf(over.id) : null;
    if (!to || to.side === from.side) {
      setPick(null);
      return;
    }
    link(
      from.side === "left" ? from.pair : to.pair,
      from.side === "right" ? from.pair : to.pair,
    );
  };
  const labelOf = (id: string | number) => {
    const { side, pair } = cardOf(id);
    const p = pairs[pair]?.props;
    return String((side === "left" ? p?.left : p?.right) ?? "");
  };
  const announcements: Announcements = {
    onDragStart: ({ active: card }) => `Picked up ${labelOf(card.id)}.`,
    onDragOver: ({ over }) =>
      over ? `Over ${labelOf(over.id)}.` : "Not over a card.",
    onDragEnd: ({ active: card, over }) =>
      over
        ? `Dropped ${labelOf(card.id)} on ${labelOf(over.id)}.`
        : `Put ${labelOf(card.id)} back.`,
    onDragCancel: ({ active: card }) => `Put ${labelOf(card.id)} back.`,
  };

  // Where every card sits, for the links drawn between them.
  const boardRef = React.useRef<HTMLDivElement>(null);
  const cardRefs = React.useRef(new Map<string, HTMLElement>());
  const [boxes, setBoxes] = React.useState<Record<string, Box>>({});
  React.useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const next: Record<string, Box> = {};
      for (const [key, el] of cardRefs.current) {
        next[key] = {
          x: el.offsetLeft,
          y: el.offsetTop,
          w: el.offsetWidth,
          h: el.offsetHeight,
        };
      }
      setBoxes(next);
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(board);
    return () => seen.disconnect();
  }, [lefts, rights]);

  const colourOf = (pair: number) => {
    // In the order they were matched; a block answered before, by pair.
    const found = state.matched.indexOf(pair);
    const at = found < 0 && block.settled ? pair : found;
    return at < 0 ? undefined : PAIR_COLOURS[at % PAIR_COLOURS.length];
  };
  /** Tried with the card in hand and found wrong: ruled out. */
  const ruledOut = (side: "left" | "right", pair: number) =>
    pick !== null &&
    pick.side !== side &&
    state.tried.includes(
      side === "right" ? `${pick.pair}-${pair}` : `${pair}-${pick.pair}`,
    );

  const labelNode = (side: Side, pair: number) => {
    const p = pairs[pair]?.props;
    if (!p) return null;
    return side === "left" && p.leftSign ? (
      <SignArt slug={p.leftSign} label={p.left} size="sm" />
    ) : (
      <span className="min-w-0">
        {richText(String(side === "left" ? p.left : p.right), true)}
      </span>
    );
  };

  const card = (side: Side, pair: number, row: number) => {
    if (!pairs[pair]) return null;
    const colour = colourOf(pair);
    const picked = pick?.side === side && pick.pair === pair;
    const ruled = !colour && ruledOut(side, pair);
    // A card that can take the one in hand: its dot lights up.
    const open = !colour && !ruled && pick !== null && pick.side !== side;
    const shaking =
      !colour &&
      shake !== null &&
      (side === "left" ? shake.left : shake.right) === pair;
    return (
      // Dealt onto the table one by one, row by row (`deck.css`); the card
      // in it is new on each shake, its place on the table is not.
      <div
        key={`${side}-${pair}`}
        // Measured for the links: the card fills it, and the card's own
        // moves (dealt in, lifted, shaken) do not move it.
        ref={(el) => {
          if (el) cardRefs.current.set(`${side}-${pair}`, el);
          else cardRefs.current.delete(`${side}-${pair}`);
        }}
        className="deck-dealt grid"
        style={
          {
            "--deck-i": row * 2 + (side === "right" ? 1 : 0),
            "--deck-deal-r": side === "left" ? "-4deg" : "4deg",
          } as React.CSSProperties
        }
      >
        <MatchCard
          key={`${side}-${pair}-${shaking ? shake.n : 0}`}
          id={cardId(side, pair)}
          side={side}
          label={labelOf(cardId(side, pair))}
          colour={colour}
          picked={picked}
          ruled={ruled}
          open={open}
          shaking={shaking}
          disabled={!active || Boolean(colour) || ruled}
          // Only the other side's open cards take a drop.
          droppable={open && dragging !== null}
          onTap={() => tap(side, pair)}
        >
          {labelNode(side, pair)}
        </MatchCard>
      </div>
    );
  };

  /** Every matched pair's link, in the colour of its cards. */
  const links = pairs.flatMap((_, pair) => {
    const colour = colourOf(pair);
    const from = boxes[`left-${pair}`];
    const to = boxes[`right-${pair}`];
    if (!colour || !from || !to) return [];
    const { line, head } = linkPath(from, to);
    return [
      <g key={pair} className={colour.line}>
        <path
          d={line}
          pathLength={1}
          className="match-link"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <path d={head} className="match-head" fill="currentColor" />
      </g>,
    ];
  });
  const missFrom = shake ? boxes[`left-${shake.left}`] : undefined;
  const missTo = shake ? boxes[`right-${shake.right}`] : undefined;
  const miss =
    shake && missFrom && missTo ? linkPath(missFrom, missTo) : undefined;

  const hint = all
    ? null
    : dragging
      ? "Drop it on its partner."
      : pick === null
        ? "Drag a card to its partner, or tap both."
        : `Now its partner on the ${pick.side === "left" ? "right" : "left"}.`;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      <div className="flex min-h-5 items-center justify-between gap-3">
        <p
          aria-live="polite"
          className={cn(
            "lt-small m-0 transition-colors",
            pick ? "text-state-now" : "text-ink-2",
          )}
        >
          {hint ?? "Every pair linked."}
        </p>
        <span aria-hidden className="flex shrink-0 gap-1">
          {pairs.map((_, i) => {
            // One pip a pair, filled in the colours in the order matched.
            const colour =
              i < state.matched.length || block.settled
                ? PAIR_COLOURS[i % PAIR_COLOURS.length]
                : undefined;
            return (
              <span
                key={i}
                className={cn(
                  "h-1.5 w-4 rounded-full transition-colors duration-300",
                  colour ? colour.port : "bg-line",
                )}
              />
            );
          })}
        </span>
      </div>
      <DndContext
        sensors={sensors}
        // The card under the finger, never the one the lifted card covers most.
        collisionDetection={pointerWithin}
        autoScroll={false}
        accessibility={{
          announcements,
          screenReaderInstructions: {
            draggable: "Tap a card, then the one it goes with.",
          },
        }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setDragging(null);
          setPick(null);
        }}
      >
        <div
          ref={boardRef}
          role="group"
          className="relative grid grid-cols-2 gap-x-12 gap-y-3 sm:gap-x-16"
        >
          {/* Drawn first, so the cards and their dots sit over the ends. */}
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full overflow-visible"
          >
            {links}
            {miss ? (
              <path
                key={shake?.n}
                d={miss.line}
                pathLength={1}
                className="match-miss text-danger-line"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            ) : null}
          </svg>
          {lefts.map((l, row) => (
            <React.Fragment key={row}>
              {card("left", l, row)}
              {card("right", rights[row] ?? row, row)}
            </React.Fragment>
          ))}
          <DragCable boardRef={boardRef} boxes={boxes} />
        </div>
        <DragOverlay dropAnimation={null} modifiers={[aboveTheFinger]}>
          {dragging ? (
            <div className="lt-tile deck-card deck-card-sm deck-ghost match-ghost relative flex size-full min-h-16 items-center justify-center px-3 py-2.5 text-center leading-snug font-semibold text-ink">
              <span aria-hidden className="deck-card-frame" />
              <span className="relative">
                {labelNode(dragging.side, dragging.pair)}
              </span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

/**
 * One card: a button to tap, a card to drag, and a place to drop the card
 * in hand. Its dot sits on the edge facing the other column.
 */
function MatchCard({
  id,
  side,
  label,
  colour,
  picked,
  ruled,
  open,
  shaking,
  disabled,
  droppable,
  onTap,
  children,
}: {
  id: string;
  side: Side;
  label: string;
  colour: (typeof PAIR_COLOURS)[number] | undefined;
  picked: boolean;
  ruled: boolean;
  open: boolean;
  shaking: boolean;
  disabled: boolean;
  droppable: boolean;
  onTap: () => void;
  children: React.ReactNode;
}) {
  const drag = useDraggable({ id, disabled });
  const drop = useDroppable({ id, disabled: !droppable });
  const over = droppable && drop.isOver;
  return (
    <Button
      ref={(el) => {
        drag.setNodeRef(el);
        drop.setNodeRef(el);
      }}
      {...drag.listeners}
      type="button"
      variant="paper"
      aria-pressed={picked}
      aria-label={ruled ? `${label}, already tried` : undefined}
      disabled={disabled}
      onClick={onTap}
      data-nudge-target={picked || colour ? undefined : ""}
      data-matched={colour ? "" : undefined}
      data-ruled={ruled || undefined}
      data-wrong={shaking || undefined}
      data-over={over || undefined}
      data-lifted={drag.isDragging || undefined}
      style={
        {
          "--deck-hue": colour?.hue,
          // The card in hand leans towards the other column.
          "--deck-lean": side === "left" ? "-1.5deg" : "1.5deg",
        } as React.CSSProperties
      }
      className={cn(
        // `touch-none`: on a phone a finger on a card drags it, not the
        // page. The card's look and its states are `deck.css`'s.
        "lt-tile deck-card deck-card-sm relative h-auto min-h-16 w-full touch-none justify-center gap-2 border-0 px-3 py-2.5 text-center leading-snug font-semibold whitespace-normal text-ink select-none focus-visible:outline-state-now disabled:opacity-100 [&_img]:pointer-events-none",
        colour && "match-lock",
        ruled && "text-ink-3 disabled:opacity-60",
        shaking && "dr-shake",
      )}
    >
      <span aria-hidden className="deck-card-frame" />
      <span className="relative flex min-w-0 items-center justify-center gap-2">
        <InAnswer>{children}</InAnswer>
      </span>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full border-2 ring-[3px] ring-background transition-colors duration-150",
          side === "left" ? "-right-2" : "-left-2",
          colour
            ? colour.port
            : picked || over
              ? "border-state-now bg-state-now text-state-now"
              : open
                ? "border-state-now bg-background"
                : shaking
                  ? "border-danger-line bg-danger-line"
                  : "border-line bg-background",
          picked && !colour && "match-port-live",
          ruled && "opacity-0",
        )}
      />
    </Button>
  );
}

/**
 * The line from the dragged card's dot to the finger: marching while it
 * looks for a partner, snapping to a card's dot when over one. Its own
 * component, so a move redraws the line and nothing else.
 */
function DragCable({
  boardRef,
  boxes,
}: {
  boardRef: React.RefObject<HTMLDivElement | null>;
  boxes: Record<string, Box>;
}) {
  const [cable, setCable] = React.useState<{
    from: { side: Side; pair: number };
    origin: { x: number; y: number };
    delta: { x: number; y: number };
    over: { side: Side; pair: number } | null;
  } | null>(null);
  useDndMonitor({
    onDragStart: ({ active, activatorEvent }) => {
      const board = boardRef.current?.getBoundingClientRect();
      const at = activatorEvent as PointerEvent | null;
      if (!board || !at) return;
      setCable({
        from: cardOf(active.id),
        origin: { x: at.clientX - board.left, y: at.clientY - board.top },
        delta: { x: 0, y: 0 },
        over: null,
      });
    },
    onDragMove: ({ delta, over }) =>
      setCable((c) =>
        c ? { ...c, delta, over: over ? cardOf(over.id) : null } : c,
      ),
    onDragEnd: () => setCable(null),
    onDragCancel: () => setCable(null),
  });
  if (!cable) return null;
  const from = boxes[`${cable.from.side}-${cable.from.pair}`];
  if (!from) return null;
  const dir = cable.from.side === "left" ? 1 : -1;
  const x1 = cable.from.side === "left" ? from.x + from.w + 1 : from.x - 1;
  const y1 = from.y + from.h / 2;
  const target =
    cable.over && cable.over.side !== cable.from.side
      ? boxes[`${cable.over.side}-${cable.over.pair}`]
      : undefined;
  const x2 = target
    ? cable.from.side === "left"
      ? target.x - 1
      : target.x + target.w + 1
    : cable.origin.x + cable.delta.x;
  const y2 = target ? target.y + target.h / 2 : cable.origin.y + cable.delta.y;
  const bend = Math.max(18, Math.abs(x2 - x1) * 0.5);
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 z-10 size-full overflow-visible text-state-now"
    >
      <path
        d={`M ${x1} ${y1} C ${x1 + dir * bend} ${y1}, ${x2 - dir * bend} ${y2}, ${x2} ${y2}`}
        className={target ? undefined : "match-cable"}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <circle cx={x2} cy={y2} r={target ? 7 : 5} fill="currentColor" />
    </svg>
  );
}
