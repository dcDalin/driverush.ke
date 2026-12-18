/**
 * `<Swipe>`: a stack of cards, each swiped left or right (Gonasi's swipe
 * and sort). Drag the top card, fling it, tap the big buttons, or press the
 * arrow keys. A wrong side shakes the card back, says why (the item's
 * `because`) and is crossed out for that card: it must go the other way.
 * Done when every card is in its pile; a review of both piles ends it.
 *
 * In a road test it is one go: a card goes where it is swiped, with no
 * sound, reason or second try; the review shows which were wrong.
 *
 *     <Swipe id="legal-or-not" left="Legal" right="Not legal" why="..."
 *       skills="lane-discipline">
 *       Is it legal?
 *       <Item side="left" because="...">Overtaking on the right</Item>
 *       <Item side="right" because="...">
 *         <SignArt slug="overtaking-of-four-wheeled-vehicles-prohibited" />
 *         Overtaking past this sign
 *       </Item>
 *     </Swipe>
 */
import "./deck.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import {
  animate,
  motion,
  type MotionValue,
  type PanInfo,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import * as React from "react";

import { itemsScore } from "~/lib/lesson/score";

import { useRevealRef } from "../glide";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers, whyWith } from "../why";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { Rich } from "./rich";
import { Item } from "./sort";
import { cue } from "./use-question";

type Side = "left" | "right";

type SwipeState = {
  /** Cards in their pile, in the order they went. */
  placed: number[];
  mistakes: number;
  lastMiss: number | null;
  /** The side tried for the top card and found wrong. */
  ruled?: Side | null;
  seed?: string;
  /** A road test: the side each card was swiped to. */
  picks?: Record<number, Side>;
};

/** Past this far (px), or flung, a drag counts as a swipe. */
const SWIPE_PX = 80;
const FLING = 500;

export function Swipe({
  id,
  left,
  right,
  why,
  children,
}: {
  id: string;
  /** The left pile's name ("Legal"). */
  left: string;
  /** The right pile's name ("Not legal"). */
  right: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const items = partsOf(children, Item);
  const prompt = promptOf(children, [Item]);
  const [state, setState] = React.useState<SwipeState>(
    () =>
      (block.savedState as SwipeState | undefined) ?? {
        placed: [],
        mistakes: 0,
        lastMiss: null,
        seed: Math.random().toString(36).slice(2, 8),
      },
  );
  const order = React.useMemo(
    () =>
      seededShuffle(
        items.map((_, i) => i),
        `${id}:${state.seed ?? ""}`,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, items.length, state.seed],
  );
  const settled = block.settled;
  const waiting = settled ? [] : order.filter((i) => !state.placed.includes(i));
  const current = waiting[0];
  const { active, result, complete, setFooter, save, sound } = block;
  const name = (side: Side) => (side === "left" ? left : right);
  const sideOf = (i: number): Side =>
    items[i]?.props.side === "right" ? "right" : "left";

  React.useEffect(() => {
    if (!active || result) return;
    if (current === undefined) {
      const firstTime = Math.max(0, items.length - state.mistakes);
      complete(
        {
          score: itemsScore(items.length, state.mistakes),
          tries: 1 + state.mistakes,
          revealed: false,
        },
        {
          tone:
            state.mistakes === 0 ? "right" : block.test ? "wrong" : "neutral",
          title:
            state.mistakes === 0
              ? "All swiped, first time."
              : block.test
                ? "Not this time."
                : "All swiped.",
          message:
            state.mistakes === 0
              ? undefined
              : `${firstTime} of ${items.length} the right way${block.test ? "" : " first time"}.`,
          why: block.test
            ? undefined
            : whyWith(
                why,
                <WhyAnswers
                  title="Choose any one to see which way it goes, and why."
                  answers={items.map((item, i) => ({
                    label: item.props.children,
                    correct: true,
                    because: (
                      <>
                        <strong>{name(sideOf(i))}.</strong> {item.props.because}
                      </>
                    ),
                  }))}
                />,
              ),
        },
      );
    } else {
      setFooter({
        tone: "neutral",
        message: `${state.placed.length} of ${items.length} swiped`,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, current, state, items.length, complete, setFooter, why]);

  /** The card swiped one way: to its pile, or shaken back. */
  const decide = (side: Side) => {
    if (current === undefined || !active) return;
    if (state.ruled === side) return;
    const goes = sideOf(current);
    let next: SwipeState;
    if (block.test) {
      next = {
        ...state,
        placed: [...state.placed, current],
        mistakes: state.mistakes + (goes === side ? 0 : 1),
        picks: { ...state.picks, [current]: side },
        lastMiss: null,
        ruled: null,
      };
    } else if (goes === side) {
      cue(sound, "correct");
      next = {
        ...state,
        placed: [...state.placed, current],
        lastMiss: null,
        ruled: null,
      };
    } else {
      cue(sound, "wrong");
      next = {
        ...state,
        mistakes: state.mistakes + 1,
        lastMiss: current,
        ruled: side,
      };
    }
    setState(next);
    save(next);
  };

  const missed = state.lastMiss !== null ? items[state.lastMiss] : undefined;
  const missedRef = useRevealRef<HTMLParagraphElement>(
    `${current}-${state.mistakes}`,
  );

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      {current !== undefined ? (
        <div className="flex flex-col gap-3">
          <Stack
            cards={waiting.slice(0, 3).map((i) => ({
              key: i,
              node: <Rich>{items[i]?.props.children}</Rich>,
            }))}
            missKey={state.lastMiss === current ? state.mistakes : 0}
            left={left}
            right={right}
            ruled={state.ruled ?? null}
            active={active}
            decide={decide}
            leaves={(side) => block.test || sideOf(current) === side}
            count={`${state.placed.length + 1} of ${items.length}`}
          />
          {missed?.props.because ? (
            <p
              ref={missedRef}
              aria-live="polite"
              className="lt-small m-0 rounded-soft bg-danger-soft px-3 py-2 text-danger-strong"
            >
              {missed.props.because}
            </p>
          ) : null}
        </div>
      ) : (
        <Piles
          items={items}
          order={settled && !(block.test && state.picks) ? order : state.placed}
          sideOf={sideOf}
          picked={block.test ? state.picks : undefined}
          left={left}
          right={right}
        />
      )}
    </div>
  );
}

/** Past this far (px) a card under the top one has risen into its place. */
const PULL_PX = 170;

/** Where a card sits in the deck, by its depth (0 the top, 3 not yet
 * dealt): a little lower, smaller and turned each card down, so the deck
 * reads as cards on a table. Between depths it is drawn between poses. */
const DEPTHS = [0, 1, 2, 3];
const POSE_Y = [0, 16, 30, 40];
const POSE_SCALE = [1, 0.95, 0.9, 0.86];
const POSE_ROTATE = [0, -3.2, 2.8, 0];
const POSE_OPACITY = [1, 1, 1, 0];

const SETTLE = { type: "spring", stiffness: 380, damping: 32 } as const;

type Top = { x: MotionValue<number>; el: HTMLDivElement | null };

/** The deck: the top card and the two under it, the buttons and the arrow
 * keys. Each card keeps its element as it rises, so the one under the top
 * card comes up as the top one is dragged away, and is already in place
 * when it goes. */
function Stack({
  cards,
  missKey,
  left,
  right,
  ruled,
  active,
  decide,
  leaves,
  count,
}: {
  /** The cards still to swipe, the top one first (at most three). */
  cards: { key: number; node: React.ReactNode }[];
  /** Changes on each wrong swipe of the top card: it shakes back. */
  missKey: number;
  left: string;
  right: string;
  ruled: Side | null;
  active: boolean;
  decide: (side: Side) => void;
  /** Whether a swipe that way sends the card to a pile (right, or a test). */
  leaves: (side: Side) => boolean;
  count: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const topKey = cards[0]?.key ?? -1;
  // How far the top card is on its way out, 0 to 1: the cards under it
  // rise with it.
  const pull = useMotionValue(0);
  const top = React.useRef<Top | null>(null);
  const [leavingKey, setLeavingKey] = React.useState<number | null>(null);
  const leaving = leavingKey === topKey;

  // A new top card: the cards under it have taken the pull into their
  // own place (see `DeckCard`), so it starts again from nothing.
  React.useLayoutEffect(() => {
    pull.jump(0);
  }, [pull, topKey]);

  const onTop = React.useCallback((t: Top) => {
    top.current = t;
  }, []);

  const go = React.useCallback(
    (side: Side) => {
      const card = top.current;
      if (leaving || !active || side === ruled || !card) return;
      if (!leaves(side) || reduce) {
        decide(side);
        return;
      }
      // The card flies off that way, turning as it goes, while the next
      // one rises into its place; then it goes to its pile.
      setLeavingKey(topKey);
      const width = card.el?.offsetWidth ?? 320;
      const from = card.x.get();
      const to = (side === "left" ? -1 : 1) * (width * 1.25 + 120);
      void animate(card.x, to, {
        // Quicker the further a drag already took it.
        duration: 0.2 + 0.16 * (1 - Math.min(1, Math.abs(from) / width)),
        ease: [0.4, 0, 1, 1],
      }).then(() => decide(side));
    },
    [active, decide, leaves, leaving, reduce, ruled, topKey],
  );

  // Arrow keys: left and right, while this block is being played.
  React.useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [role='slider']")) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      go(e.key === "ArrowLeft" ? "left" : "right");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, go]);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="lt-small font-bold text-ink-2">{count}</span>
        <span className="lt-small text-ink-2">Swipe, or tap a side</span>
      </div>
      <div className="swipe-deck relative h-[18rem] [@media(max-height:620px)]:h-[14rem]">
        {cards
          .map((card, depth) => (
            <DeckCard
              key={card.key}
              depth={depth}
              pull={pull}
              reduce={reduce}
              onTop={onTop}
              drag={depth === 0 && active && !leaving}
              missKey={depth === 0 ? missKey : 0}
              ruled={ruled}
              go={go}
              left={left}
              right={right}
            >
              {card.node}
            </DeckCard>
          ))
          .reverse()}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(["left", "right"] as const).map((side) => {
          const out = ruled === side;
          return (
            <Button
              key={side}
              type="button"
              variant={out ? "paper" : "ink"}
              size="lg"
              disabled={!active || out || leaving}
              onClick={() => go(side)}
              data-nudge-target=""
              className={cn(
                "lesson-press h-auto min-h-13 gap-2 px-3 py-3 whitespace-normal select-none",
                out &&
                  "border-2 border-danger-line/60 bg-transparent text-ink-2 line-through decoration-danger-line shadow-none disabled:opacity-100",
              )}
            >
              {side === "left" ? <Icon icon={ArrowLeftIcon} size={18} /> : null}
              {side === "left" ? left : right}
              {side === "right" ? (
                <Icon icon={ArrowRightIcon} size={18} />
              ) : null}
            </Button>
          );
        })}
      </div>
    </>
  );
}

/** One card of the deck. Its place is a depth that springs from where it
 * was to where it is now: dealt in from below the deck, risen a step each
 * time the card over it goes, and part of a step as that card is dragged
 * away (`pull`). Only the top card is dragged. */
function DeckCard({
  depth,
  pull,
  reduce,
  onTop,
  drag,
  missKey,
  ruled,
  go,
  left,
  right,
  children,
}: {
  depth: number;
  pull: MotionValue<number>;
  reduce: boolean;
  onTop: (top: Top) => void;
  drag: boolean;
  missKey: number;
  ruled: Side | null;
  go: (side: Side) => void;
  left: string;
  right: string;
  children: React.ReactNode;
}) {
  const el = React.useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  // Where it is in the deck; a new card is dealt in from one deeper.
  const place = useMotionValue(reduce ? depth : depth + 1);
  // 1 while a card is over it: it rises with that card's pull.
  const under = useMotionValue(depth > 0 ? 1 : 0);
  const at = useTransform<number, number>(
    [place, under, pull],
    ([p = 0, u = 0, q = 0]) => Math.max(0, p - u * q),
  );
  const y = useTransform(at, DEPTHS, POSE_Y);
  const scale = useTransform(at, DEPTHS, POSE_SCALE);
  const tilt = useTransform(at, DEPTHS, POSE_ROTATE);
  const opacity = useTransform(at, DEPTHS, POSE_OPACITY);
  // A card under the top one is a little in shadow, its face not yet
  // showing.
  const shade = useTransform(at, [0, 1, 2], [0, 0.04, 0.08]);
  const face = useTransform(at, [0, 0.75], [1, 0]);

  // Dragging: the card turns from its foot as it goes, lifts while held,
  // and the side it is heading to shows on it.
  const rotate = useTransform(x, [-220, 0, 220], [-16, 0, 16]);
  const leftShow = useTransform(x, [-120, -24, 0], [1, 0, 0]);
  const rightShow = useTransform(x, [0, 24, 120], [0, 0, 1]);
  const leftStamp = useTransform(leftShow, [0, 1], [0.7, 1]);
  const rightStamp = useTransform(rightShow, [0, 1], [0.7, 1]);
  const [held, setHeld] = React.useState(false);

  // A step up the deck: it starts from where it is drawn now (the pull it
  // has risen by becomes its own; `at` holds the last drawn value) and
  // settles in its new place.
  // On its first run (or a run again at the same depth) it carries on
  // from its own place.
  const was = React.useRef<number | null>(null);
  React.useLayoutEffect(() => {
    const moved = was.current !== null && was.current !== depth;
    const from = moved ? at.get() : place.get();
    was.current = depth;
    // `jump`, not `set`: a set would give it speed, and the spring would
    // throw it past its place and back.
    under.jump(depth > 0 ? 1 : 0);
    place.jump(from);
    if (reduce) {
      place.jump(depth);
      return;
    }
    const controls = animate(place, depth, SETTLE);
    return () => controls.stop();
  }, [at, depth, place, reduce, under]);

  // On top: the deck moves it, and the cards under it rise as it goes.
  React.useLayoutEffect(() => {
    if (depth !== 0) return;
    onTop({ x, el: el.current });
    return x.on("change", (v) => pull.set(Math.min(1, Math.abs(v) / PULL_PX)));
  }, [depth, onTop, pull, x]);

  // A wrong swipe: the card shakes back to the middle.
  React.useEffect(() => {
    if (missKey === 0) return;
    if (reduce) {
      x.set(0);
      return;
    }
    const controls = animate(x, [x.get(), -16, 13, -8, 4, 0], {
      duration: 0.46,
      ease: "easeInOut",
    });
    return () => controls.stop();
  }, [missKey, reduce, x]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    setHeld(false);
    const far = Math.abs(info.offset.x) > SWIPE_PX;
    const flung = Math.abs(info.velocity.x) > FLING;
    const side: Side =
      (far ? info.offset.x : info.velocity.x) < 0 ? "left" : "right";
    if ((far || flung) && side !== ruled) {
      go(side);
      return;
    }
    void animate(x, 0, { type: "spring", stiffness: 520, damping: 26 });
  };

  const isTop = depth === 0;
  return (
    <motion.div
      aria-hidden={!isTop}
      className="absolute inset-x-4 top-0 h-60 origin-bottom [@media(max-height:620px)]:h-44"
      style={{ y, scale, rotate: tilt, opacity, zIndex: 10 - depth }}
    >
      <motion.div
        ref={el}
        drag={drag ? "x" : false}
        dragSnapToOrigin={false}
        dragElastic={0.9}
        dragMomentum={false}
        onDragStart={() => setHeld(true)}
        onDragEnd={onDragEnd}
        animate={{ scale: held ? 1.035 : 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        style={{ x, rotate, touchAction: "pan-y" }}
        data-held={held || undefined}
        data-miss={missKey > 0 || undefined}
        className={cn(
          "deck-card absolute inset-0 flex origin-[50%_85%] flex-col items-center justify-center overflow-hidden p-6 text-center select-none",
          isTop
            ? "cursor-grab touch-pan-y active:cursor-grabbing"
            : "pointer-events-none",
        )}
      >
        <span aria-hidden className="deck-card-frame" />
        <motion.span
          aria-hidden
          style={{ opacity: shade }}
          className="pointer-events-none absolute inset-0 bg-black"
        />
        {isTop ? (
          <>
            {/* The side it is heading to: a wash of that side's colour
                and its name stamped on the corner that stays in sight. */}
            <motion.span
              aria-hidden
              style={{ opacity: leftShow }}
              className="pointer-events-none absolute inset-0 bg-state-now-soft"
            />
            <motion.span
              aria-hidden
              style={{ opacity: rightShow }}
              className="pointer-events-none absolute inset-0 bg-state-next-soft"
            />
            <motion.span
              aria-hidden
              style={{ opacity: leftShow, scale: leftStamp }}
              className="deck-stamp lt-small absolute top-5 right-5 rotate-8 border-state-now"
            >
              {left}
            </motion.span>
            <motion.span
              aria-hidden
              style={{ opacity: rightShow, scale: rightStamp }}
              className="deck-stamp lt-small absolute top-5 left-5 -rotate-8 border-state-next"
            >
              {right}
            </motion.span>
          </>
        ) : null}
        <motion.div
          style={{ opacity: face }}
          className="lt-prompt relative flex flex-wrap items-center justify-center gap-x-3 gap-y-2 font-bold text-balance text-ink [&>svg]:shrink-0"
        >
          {children}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** Every card in its pile, once all are swiped. */
function Piles({
  items,
  order,
  sideOf,
  picked,
  left,
  right,
}: {
  items: React.ReactElement<{ children?: React.ReactNode }>[];
  order: number[];
  sideOf: (i: number) => Side;
  picked?: Record<number, Side>;
  left: string;
  right: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {(["left", "right"] as const).map((side) => {
        const pileOf = (i: number) => picked?.[i] ?? sideOf(i);
        const inPile = order.filter((i) => pileOf(i) === side);
        return (
          <div
            key={side}
            className="flex min-h-20 flex-col gap-1.5 rounded-soft border border-dashed border-line p-2.5"
          >
            <span className="lt-small font-bold tracking-wide text-ink-2 uppercase">
              {side === "left" ? left : right}
            </span>
            {inPile.map((i) => {
              const wrong = sideOf(i) !== side;
              return (
                <span
                  key={i}
                  className={cn(
                    "lt-small dr-pop flex items-start gap-1.5 rounded-sm px-2 py-1",
                    wrong
                      ? "bg-danger-soft text-danger-strong"
                      : "bg-success-soft text-success-strong",
                  )}
                >
                  <Icon
                    icon={wrong ? CloseIcon : CheckIcon}
                    size={14}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 [&_img]:w-12 [&>svg]:w-12 [&>svg]:shrink-0">
                    <Rich>{items[i]?.props.children}</Rich>
                  </span>
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
