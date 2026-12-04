/**
 * `<Match>`: two columns to pair up (Gonasi's matching game). Tap a card on
 * either side, then its partner on the other. A right pair locks in, both
 * cards in a colour of their own; a wrong one shakes both, counts a
 * mistake, and that pairing is crossed out from then on. Done when every
 * pair is matched. Both columns are mixed with the block's id as the seed,
 * so every phone shows the same order.
 *
 *     <Match id="sign-meanings" why="..." skills="sign-shapes">
 *       Match each sign to what it tells you.
 *       <Pair leftSign="give-way" right="Give way to traffic on the main road" />
 *       <Pair left="Red circle" right="An order you must obey" />
 *     </Match>
 */
import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { CheckIcon } from "~/components/brand/icons";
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
 * one too). Written out whole so the classes are built.
 */
const PAIR_COLOURS = [
  {
    card: "border-plate-blue bg-plate-blue/10",
    dot: "bg-plate-blue text-plate-blue-foreground",
  },
  {
    card: "border-magenta bg-magenta/10",
    dot: "bg-magenta text-magenta-foreground",
  },
  {
    card: "border-amber bg-amber/15",
    dot: "bg-amber text-amber-foreground",
  },
  {
    card: "border-route-cyan bg-route-cyan/12",
    dot: "bg-route-cyan text-route-cyan-foreground",
  },
  {
    card: "border-kenya-green bg-kenya-green/10",
    dot: "bg-kenya-green text-kenya-green-foreground",
  },
  {
    card: "border-hazard bg-hazard/12",
    dot: "bg-hazard text-hazard-foreground",
  },
] as const;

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

  const colourOf = (pair: number) => {
    // In the order they were matched; a block answered before, by pair.
    const found = state.matched.indexOf(pair);
    const at = found < 0 && block.settled ? pair : found;
    return at < 0 ? undefined : PAIR_COLOURS[at % PAIR_COLOURS.length];
  };
  /** Tried with the card in hand and found wrong: crossed out. */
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
    const shaking =
      !colour &&
      shake !== null &&
      (side === "left" ? shake.left : shake.right) === pair;
    return (
      <Button
        key={`${side}-${pair}-${shaking ? shake.n : 0}`}
        type="button"
        variant="paper"
        aria-pressed={picked}
        disabled={!active || Boolean(colour) || ruled}
        onClick={() => tap(side, pair)}
        data-nudge-target={picked ? undefined : ""}
        className={cn(
          "lt-tile relative h-auto min-h-14 w-full justify-center gap-2 border-2 bg-tile px-2.5 py-2 text-center leading-snug font-semibold whitespace-normal lip-tile hover:bg-tile-hover disabled:opacity-100",
          picked &&
            "border-state-now bg-tile-picked lip-tile-picked hover:bg-tile-picked",
          colour && cn(colour.card, "dr-pop text-ink shadow-none"),
          ruled &&
            "border-danger-line/60 bg-transparent text-ink-2 line-through decoration-danger-line shadow-none",
          shaking && "dr-shake border-danger-line",
        )}
      >
        {side === "left" && p.leftSign ? (
          <SignArt slug={p.leftSign} label={p.left} size="sm" />
        ) : (
          <span className="min-w-0">
            {richText(String(side === "left" ? p.left : p.right), true)}
          </span>
        )}
        {colour ? (
          <span
            aria-hidden
            className={cn(
              "absolute -top-2 -right-2 grid size-5 place-items-center rounded-full ring-2 ring-surface",
              colour.dot,
            )}
          >
            <Icon icon={CheckIcon} size={12} />
          </span>
        ) : null}
      </Button>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      {!all ? (
        <p className="lt-small m-0 text-ink-2">
          Tap a card, then the one it goes with.
        </p>
      ) : null}
      <div role="group" className="grid grid-cols-2 gap-x-3 gap-y-2.5">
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
