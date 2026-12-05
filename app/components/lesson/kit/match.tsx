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
import "./match.css";

import * as React from "react";

import { Button } from "~/components/ui/button";
import { itemsScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { whyWith } from "../why";
import { Pair } from "./pair";
import { partsOf, Prompt, promptOf, seededShuffle } from "./parts";
import { richText } from "./rich";
import { SignArt } from "./sign-art";
import { cue } from "./use-question";

/**
 * Each matched pair's colour, from the house voices (Gonasi gave each pair
 * one too): the cards, their dots, the link between them and the pip in
 * the count. No red (a wrong pair), and blue last (the card in hand is
 * blue). Written out whole so the classes are built.
 */
const PAIR_COLOURS = [
  {
    card: "border-magenta bg-magenta/12",
    port: "border-magenta bg-magenta",
    line: "text-magenta",
  },
  {
    card: "border-amber bg-amber/15",
    port: "border-amber bg-amber",
    line: "text-amber",
  },
  {
    card: "border-route-cyan bg-route-cyan/12",
    port: "border-route-cyan bg-route-cyan",
    line: "text-route-cyan",
  },
  {
    card: "border-kenya-green bg-kenya-green/12",
    port: "border-kenya-green bg-kenya-green",
    line: "text-kenya-green",
  },
  {
    card: "border-olive bg-olive/15",
    port: "border-olive bg-olive",
    line: "text-olive",
  },
  {
    card: "border-plate-blue bg-plate-blue/12",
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

type Pick = { side: "left" | "right"; pair: number } | null;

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

  const tap = (side: "left" | "right", pair: number) => {
    if (!active || state.matched.includes(pair)) return;
    feel("tap");
    if (!pick || pick.side === side) {
      setPick(
        pick?.side === side && pick.pair === pair ? null : { side, pair },
      );
      return;
    }
    const left = side === "left" ? pair : pick.pair;
    const right = side === "right" ? pair : pick.pair;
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

  const card = (side: "left" | "right", pair: number) => {
    const p = pairs[pair]?.props;
    if (!p) return null;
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
      <Button
        key={`${side}-${pair}-${shaking ? shake.n : 0}`}
        ref={(el) => {
          if (el) cardRefs.current.set(`${side}-${pair}`, el);
          else cardRefs.current.delete(`${side}-${pair}`);
        }}
        type="button"
        variant="paper"
        aria-pressed={picked}
        aria-label={
          ruled
            ? `${String(side === "left" ? p.left : p.right)}, already tried`
            : undefined
        }
        disabled={!active || Boolean(colour) || ruled}
        onClick={() => tap(side, pair)}
        data-nudge-target={picked || colour ? undefined : ""}
        className={cn(
          "lt-tile relative h-auto min-h-14 w-full justify-center gap-2 border-2 bg-tile px-3 py-2.5 text-center leading-snug font-semibold whitespace-normal lip-tile hover:bg-tile-hover focus-visible:outline-state-now disabled:opacity-100",
          picked &&
            "-translate-y-0.5 border-state-now bg-tile-picked lip-tile-picked hover:bg-tile-picked",
          colour && cn(colour.card, "match-lock text-ink shadow-none"),
          ruled &&
            "border-dashed border-line bg-transparent text-ink-3 shadow-none disabled:opacity-60",
          shaking && "dr-shake border-danger-line bg-tile-wrong",
        )}
      >
        {side === "left" && p.leftSign ? (
          <SignArt slug={p.leftSign} label={p.left} size="sm" />
        ) : (
          <span className="min-w-0">
            {richText(String(side === "left" ? p.left : p.right), true)}
          </span>
        )}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full border-2 ring-[3px] ring-background transition-colors duration-150",
            side === "left" ? "-right-2" : "-left-2",
            colour
              ? colour.port
              : picked
                ? "match-port-live border-state-now bg-state-now text-state-now"
                : open
                  ? "border-state-now bg-background"
                  : shaking
                    ? "border-danger-line bg-danger-line"
                    : "border-line bg-background",
            ruled && "opacity-0",
          )}
        />
      </Button>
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
    : pick === null
      ? "Tap a card, then the one it goes with."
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
            {card("left", l)}
            {card("right", rights[row] ?? row)}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
