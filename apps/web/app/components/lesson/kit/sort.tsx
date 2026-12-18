/**
 * `<Sort>`: things to put in one of two or three bins, one at a time. A
 * wrong bin shakes, says why (the item's `because`) and the item stays to be
 * sorted again; the block is done when every item is in its bin.
 *
 * The things to sort are a deck of cards (`deck.css`, CSS only): the top
 * one and the two under it, fanned. A card put in its bin flies into that
 * bin's pile while the one under it rises into its place.
 *
 * In a road test it is one go, as every block there: an item goes where it
 * is put, with no sound, reason or second try; at the end each shows right
 * or wrong (the wrong ones say their bin), and the reasons wait for the
 * test's end.
 *
 *     <Sort id="stop-or-yield" bins={["STOP", "GIVE WAY"]} why="...">
 *       Which sign is it?
 *       <Item bin="STOP" because="...">Wheels must stop</Item>
 *     </Sort>
 */
import "./deck.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon, CloseIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { itemsScore } from "~/lib/lesson/score";

import { useRevealRef } from "../glide";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers, whyWith } from "../why";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { Rich } from "./rich";
import { cue } from "./use-question";

type ItemProps = {
  /** The bin it goes in (`<Sort>`). */
  bin?: string;
  /** The way it is swiped (`<Swipe>`). */
  side?: "left" | "right";
  because?: string;
  children?: React.ReactNode;
};

/** One thing to sort (read by `<Sort>`, and by `<Swipe>`). */
export function Item(_: ItemProps) {
  return null;
}

type SortState = {
  placed: number[];
  mistakes: number;
  lastMiss: number | null;
  /** Bins tried for the item in hand and found wrong: not to be tried again. */
  ruled?: string[];
  /** This attempt's own order of the items (kept with the answers). */
  seed?: string;
  /** A road test: the bin each item was put in, right or wrong. */
  picks?: Record<number, string>;
};

export function Sort({
  id,
  bins,
  why,
  children,
}: {
  id: string;
  bins: readonly string[];
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const items = partsOf(children, Item);
  const prompt = promptOf(children, [Item]);
  const [state, setState] = React.useState<SortState>(
    () =>
      (block.savedState as SortState | undefined) ?? {
        placed: [],
        mistakes: 0,
        lastMiss: null,
        // A new order each attempt, so the bins are read, not remembered.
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

  React.useEffect(() => {
    if (!active || result) return;
    if (current === undefined) {
      const firstTime = items.length - state.mistakes;
      complete(
        {
          score: itemsScore(items.length, state.mistakes),
          // A wrong bin is a miss: the bar shows it as not first time (in
          // a road test, amber), as the result counts it.
          tries: 1 + state.mistakes,
          revealed: false,
        },
        {
          tone:
            state.mistakes === 0 ? "right" : block.test ? "wrong" : "neutral",
          title:
            state.mistakes === 0
              ? "All sorted, first time."
              : block.test
                ? "Not this time."
                : "All sorted.",
          message:
            state.mistakes === 0
              ? undefined
              : block.test
                ? `${Math.max(0, firstTime)} of ${items.length} in the right bin.`
                : `${Math.max(0, firstTime)} of ${items.length} in the right bin first time.`,
          // A road test: the reasons wait for the end.
          why: block.test
            ? undefined
            : whyWith(
                why,
                <WhyAnswers
                  title="Choose any one to see where it goes, and why."
                  answers={items.map((item) => ({
                    label: item.props.children,
                    correct: true,
                    because: (
                      <>
                        <strong>{item.props.bin}.</strong> {item.props.because}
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
        message: `${state.placed.length} of ${items.length} sorted`,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, current, state, items.length, complete, setFooter, why]);

  const place = (bin: string) => {
    if (current === undefined) return;
    const item = items[current];
    if (!item) return;
    let next: SortState;
    if (block.test) {
      // One go: it stays where it was put, and nothing says yet.
      next = {
        ...state,
        placed: [...state.placed, current],
        mistakes: state.mistakes + (item.props.bin === bin ? 0 : 1),
        picks: { ...state.picks, [current]: bin },
        lastMiss: null,
        ruled: [],
      };
    } else if (item.props.bin === bin) {
      cue(sound, "correct");
      next = {
        ...state,
        placed: [...state.placed, current],
        lastMiss: null,
        ruled: [],
      };
    } else {
      cue(sound, "wrong");
      next = {
        ...state,
        mistakes: state.mistakes + 1,
        lastMiss: current,
        ruled: [...(state.ruled ?? []), bin],
      };
    }
    setState(next);
    save(next);
  };

  // The card on its way to its bin: the deck has moved up under it, and
  // it goes in once it lands.
  const [flying, setFlying] = React.useState<{
    item: number;
    bin: string;
    x: number;
    y: number;
  } | null>(null);
  const deck = React.useRef<HTMLDivElement>(null);
  const piles = React.useRef<HTMLDivElement>(null);
  const placeRef = React.useRef(place);
  placeRef.current = place;
  React.useEffect(() => {
    if (!flying) return;
    const t = window.setTimeout(() => {
      setFlying(null);
      placeRef.current(flying.bin);
    }, 330);
    return () => window.clearTimeout(t);
  }, [flying]);

  /** A bin chosen: a card that goes in flies to its pile first. */
  const choose = (bin: string) => {
    if (current === undefined || flying) return;
    const goes = block.test || items[current]?.props.bin === bin;
    const card = deck.current?.querySelector<HTMLElement>(
      '[data-depth="0"] .deck-card',
    );
    const pile = piles.current?.querySelector<HTMLElement>(
      `[data-bin="${CSS.escape(bin)}"]`,
    );
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!goes || !card || !pile || still) {
      place(bin);
      return;
    }
    const a = card.getBoundingClientRect();
    const b = pile.getBoundingClientRect();
    setFlying({
      item: current,
      bin,
      x: b.left + b.width / 2 - (a.left + a.width / 2),
      // Toward the top of the pile, where its newest card shows.
      y: b.top + Math.min(b.height / 2, 40) - (a.top + a.height / 2),
    });
  };

  const missed = state.lastMiss !== null ? items[state.lastMiss] : undefined;
  // Why that bin was wrong: in view under the buttons.
  const missedRef = useRevealRef<HTMLParagraphElement>(
    `${current}-${state.mistakes}`,
  );

  // A wrong bin is crossed out and can no longer be pressed, which would
  // drop the keyboard on the page: it goes to the bin still open.
  const binsRow = React.useRef<HTMLDivElement>(null);
  const ruledCount = state.ruled?.length ?? 0;
  React.useEffect(() => {
    if (ruledCount === 0) return;
    const row = binsRow.current;
    const focused = document.activeElement;
    if (
      !row ||
      (focused && focused !== document.body && !row.contains(focused))
    )
      return;
    row.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({
      preventScroll: true,
    });
  }, [ruledCount]);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      {current !== undefined ? (
        <div className="flex flex-col gap-3">
          {/* The deck: room under the top card for the two under it. */}
          <div ref={deck} className="relative pb-6">
            {waiting.slice(0, flying ? 4 : 3).map((i, k) => {
              const away = flying?.item === i;
              // While the top card flies, the rest have moved up one.
              const depth = flying && !away ? k - 1 : k;
              const top = depth === 0 && !away;
              const miss = top && state.lastMiss === i;
              return (
                <div
                  key={i}
                  aria-hidden={!top}
                  data-depth={depth}
                  data-dealt=""
                  style={
                    {
                      "--deck-i": depth,
                      zIndex: away ? 20 : 10 - depth,
                    } as React.CSSProperties
                  }
                  className={cn(
                    "deck-slot",
                    top
                      ? "relative"
                      : away
                        ? "absolute inset-x-0 top-0"
                        : "pointer-events-none absolute inset-x-0 top-0 bottom-6",
                  )}
                >
                  <div
                    // A new key on each miss, so the shake plays again.
                    key={miss ? state.mistakes : 0}
                    data-miss={miss || undefined}
                    data-flying={away || undefined}
                    style={
                      away
                        ? ({
                            "--fly-x": `${flying.x}px`,
                            "--fly-y": `${flying.y}px`,
                            "--fly-r": flying.x < 0 ? "-9deg" : "9deg",
                          } as React.CSSProperties)
                        : undefined
                    }
                    className={cn(
                      // Room for three lines always: a card that wraps does
                      // not push the buttons under it.
                      "deck-card relative flex h-full min-h-[8.5rem] items-center justify-center overflow-hidden px-6 py-6",
                      miss && "dr-shake",
                    )}
                  >
                    <span aria-hidden className="deck-card-frame" />
                    <span aria-hidden className="deck-shade" />
                    <div className="deck-face lt-text-lg relative flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center font-bold text-balance text-ink">
                      <Rich>{items[i]?.props.children}</Rich>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div
            ref={binsRow}
            className={cn(
              "grid gap-3",
              bins.length === 3 ? "grid-cols-3" : "grid-cols-2",
            )}
          >
            {bins.map((bin) => {
              // Tried for this item and found wrong: crossed out, as a
              // wrong answer is anywhere else in a lesson.
              const ruled = (state.ruled ?? []).includes(bin);
              return (
                <Button
                  key={bin}
                  type="button"
                  variant={ruled ? "paper" : "ink"}
                  size="lg"
                  disabled={!active || ruled || flying !== null}
                  onClick={() => choose(bin)}
                  data-nudge-target=""
                  className={cn(
                    "lesson-press h-auto min-h-13 px-3 py-3 whitespace-normal select-none",
                    ruled &&
                      "border-2 border-danger-line/60 bg-transparent text-ink-2 line-through decoration-danger-line shadow-none disabled:opacity-100",
                  )}
                >
                  {bin}
                </Button>
              );
            })}
          </div>
          {/* Why the last try was wrong: under the buttons, so they never
              move under a thumb as it appears. */}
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
      ) : null}
      <div
        ref={piles}
        className={cn(
          "grid gap-3",
          bins.length === 3 ? "sm:grid-cols-3" : "grid-cols-2",
        )}
      >
        {bins.map((bin) => {
          // A road test shows each item where it was put; a lesson, where it
          // belongs (it only gets there once right).
          const binOf = (i: number) =>
            (block.test ? state.picks?.[i] : undefined) ?? items[i]?.props.bin;
          const shown =
            settled && !(block.test && state.picks) ? order : state.placed;
          const inBin = shown.filter((i) => binOf(i) === bin);
          return (
            <div
              key={bin}
              data-bin={bin}
              className="flex min-h-20 flex-col gap-1.5 rounded-soft border border-dashed border-line p-2.5"
            >
              <span className="text-[12px] font-bold tracking-wide text-ink-2 uppercase">
                {bin}
              </span>
              {inBin.map((i) => {
                const belongs = items[i]?.props.bin;
                // A road test still going: put, not judged.
                const open = block.test && current !== undefined;
                const wrong = !open && belongs !== bin;
                return (
                  <span
                    key={i}
                    className={cn(
                      "dr-pop flex items-start gap-1.5 rounded-sm px-2 py-1 text-[14px]",
                      open
                        ? "bg-surface text-ink"
                        : wrong
                          ? "bg-danger-soft text-danger-strong"
                          : "bg-success-soft text-success-strong",
                    )}
                  >
                    {open ? null : (
                      <Icon
                        icon={wrong ? CloseIcon : CheckIcon}
                        size={14}
                        className="mt-0.5 shrink-0"
                      />
                    )}
                    {/* A picture keeps its size; the words wrap under it in
                        a narrow bin. */}
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 [&>svg]:shrink-0">
                      <Rich>{items[i]?.props.children}</Rich>
                      {wrong ? (
                        <span className="font-semibold">
                          (goes in {belongs})
                        </span>
                      ) : null}
                    </span>
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
