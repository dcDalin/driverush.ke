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
import {
  animate,
  motion,
  type PanInfo,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import * as React from "react";

import { Icon } from "~/components/brand/icon";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
} from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { itemsScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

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
            key={current}
            cards={waiting.slice(0, 3).map((i) => (
              <Rich key={i}>
                <Rich>{items[i]?.props.children}</Rich>
              </Rich>
            ))}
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

/** The top card and the two under it, the buttons and the arrow keys. */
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
  cards: React.ReactNode[];
  /** Changes on each wrong swipe of this card: it shakes back. */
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
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-160, 0, 160], [-18, 0, 18]);
  const leftShow = useTransform(x, [-110, -20, 0], [1, 0, 0]);
  const rightShow = useTransform(x, [0, 20, 110], [0, 0, 1]);
  const card = React.useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = React.useState(false);

  // A wrong swipe: the card shakes back to the middle.
  React.useEffect(() => {
    if (missKey === 0) return;
    if (reduce) {
      x.set(0);
      return;
    }
    const controls = animate(x, [x.get(), -14, 12, -8, 5, 0], {
      duration: 0.42,
      ease: "easeInOut",
    });
    return () => controls.stop();
  }, [missKey, reduce, x]);

  const go = React.useCallback(
    (side: Side) => {
      if (leaving || !active || side === ruled) return;
      if (!leaves(side) || reduce) {
        decide(side);
        return;
      }
      // The card flies off that way, then goes to its pile; the next one
      // is already showing under it.
      setLeaving(true);
      const width = card.current?.offsetWidth ?? 320;
      void animate(x, (side === "left" ? -1 : 1) * (width + 160), {
        duration: 0.3,
        ease: [0.4, 0, 0.2, 1],
      }).then(() => decide(side));
    },
    [active, decide, leaves, leaving, reduce, ruled, x],
  );

  const back = () =>
    animate(x, 0, { type: "spring", stiffness: 520, damping: 32 });

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const far = Math.abs(info.offset.x) > SWIPE_PX;
    const flung = Math.abs(info.velocity.x) > FLING;
    const side: Side =
      (far ? info.offset.x : info.velocity.x) < 0 ? "left" : "right";
    if ((far || flung) && side !== ruled) {
      go(side);
      return;
    }
    void back();
  };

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

  const top = cards[0];
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="lt-small font-bold text-ink-2">{count}</span>
        <span className="lt-small text-ink-2">Swipe, or tap a side</span>
      </div>
      <div className="relative grid h-52 place-items-center [@media(max-height:620px)]:h-44">
        {/* The cards under it, a little smaller, showing at the foot. */}
        {cards
          .slice(1)
          .reverse()
          .map((_, i, under) => {
            const depth = under.length - i;
            return (
              <div
                key={depth}
                aria-hidden
                className="absolute inset-x-3 inset-y-0 rounded-soft border-2 border-line bg-tile lip-tile"
                style={{
                  transform: `translateY(${depth * 8}px) scale(${1 - depth * 0.05})`,
                }}
              />
            );
          })}
        <motion.div
          ref={card}
          drag={active && !leaving ? "x" : false}
          dragSnapToOrigin={false}
          dragElastic={0.9}
          dragMomentum={false}
          onDragEnd={onDragEnd}
          style={{ x, rotate, touchAction: "pan-y" }}
          className={cn(
            "absolute inset-x-3 inset-y-0 flex cursor-grab touch-pan-y flex-col items-center justify-center gap-2 overflow-hidden rounded-soft border-2 border-ink/15 bg-surface p-4 text-center shadow-[0_4px_0_0_var(--color-paper-lip)] select-none active:cursor-grabbing",
            missKey > 0 && "border-danger-line",
          )}
        >
          {/* Each side's name on the corner that stays in sight as the
              card goes that way. */}
          <motion.span
            aria-hidden
            style={{ opacity: leftShow }}
            className="lt-small absolute top-3 right-3 rotate-6 rounded-sm border-2 border-state-now bg-state-now-soft px-2 py-0.5 font-bold text-ink uppercase"
          >
            {left}
          </motion.span>
          <motion.span
            aria-hidden
            style={{ opacity: rightShow }}
            className="lt-small absolute top-3 left-3 -rotate-6 rounded-sm border-2 border-state-next bg-state-next-soft px-2 py-0.5 font-bold text-ink uppercase"
          >
            {right}
          </motion.span>
          <div className="lt-prompt flex flex-wrap items-center justify-center gap-x-3 gap-y-2 font-bold text-ink [&>svg]:shrink-0">
            {top}
          </div>
        </motion.div>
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
