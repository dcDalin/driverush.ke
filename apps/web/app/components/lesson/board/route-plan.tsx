/**
 * `<RoutePlan demo="right-to-two-way" why="...">The examiner says: ...</RoutePlan>`:
 * plan a route on the real 3D table, move by move, as a learner says it at
 * the school's board. The car stands at the start and the green box glows
 * where it ends; the learner picks each move (the board's own moves from
 * where the car is, `board-plan.ts`) and the car drives it, the line drawn
 * on the table behind it. Check judges the way as a drive is judged: every
 * correct way passes, a clearly longer one passes a star down, through the
 * parking when another way is open is wrong (Rule 3).
 *
 * It plays as a theory scene question does (owner, 2026-12-04):
 *  - the moves wait for the opening look from the start to the green box
 *    (`useBoardGate`), then the table says "your turn" and glows;
 *  - Check drives the whole route before the verdict lands (`revealAfter`),
 *    a caption over the table for each move as the car makes it;
 *  - a wrong move says where it really leads (`whyOff`), and stays crossed
 *    out on Try again, which keeps the right moves before it;
 *  - Show me drives the answer in gold;
 *  - after the verdict: Watch again, ½×, and "What if?" chips that drive
 *    the board's other ways (another correct way, the long way, through
 *    the parking) on the table.
 *
 * Built for a small phone: the table, the question and two rows of moves
 * fit above the step bar.
 */
import { type Route, routeOf } from "@workspace/board-core/network";
import { ROUTE_COLOR } from "@workspace/board-core/route-demos";
import type { WayKind } from "@workspace/board-core/ways";
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowLeftIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import {
  chase,
  direct,
  filming,
  hero,
  reveal,
  type Shot,
  showcase,
} from "~/lib/board/director";
import {
  flyTo,
  playSeconds,
  type StageLine,
  useStage,
} from "~/lib/board/stage";
import {
  choices,
  driven,
  judgePlan,
  LONGER_CAP,
  planFor,
  planReady,
  tileWords,
  whyOff,
} from "~/lib/lesson/board-plan";
import { pickScore } from "~/lib/lesson/score";

import { feel } from "../feel";
import { GatedAnswers } from "../kit/answer-gate";
import { AnswerButton, type AnswerState, Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import type { SceneAsk } from "../world3d/scene-cue";
import { boxAround, cameraOn, padBox } from "./board-frame";
import {
  BoardCaption,
  BoardControls,
  BoardScene,
  useBoardGate,
} from "./board-scene";
import { useBoardSlot } from "./board-stage-host";

/** A wrong first move costs a share as a four-answer question does. */
const SHARES = 4;
/** The car stands a little way onto the board, as a drive starts. */
const START_IN = 6;
/** Twice the game's playback speed: a move takes a few seconds. */
const RATE = 2;
/** The drive on Check takes about this long, however long the route. */
const CHECK_DRIVE_S = 3.4;
/** The learner's line on the table: picked, right, wrong. */
const PLANNED = "#4d8dff";
const RIGHT = "#f4f4ee";
const WRONG = "#f87171";

/** A way to drive from the "What if?" row, and its words. */
const WHAT_IF: Record<WayKind, string> = {
  answer: "The shortest way",
  also: "Another correct way",
  longer: "The long way round",
  wrong_parking: "Through the parking",
};

const lessMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The rate that drives this route in about `CHECK_DRIVE_S`. */
function checkRate(route: Route): number {
  return Math.min(8, Math.max(RATE, playSeconds(route) / CHECK_DRIVE_S));
}

export function RoutePlan({
  demo,
  why,
  children,
}: {
  id: string;
  demo: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const plan = React.useMemo(() => planFor(demo), [demo]);
  // Judged longer: the score is capped, as a drive a star down. Read from
  // the answer each render, so a score worked out again after a reload
  // keeps the cap.
  const longer = React.useRef(false);
  // The table and its gate first: the question's Check waits on the gate.
  // The script runs after render, when everything below is set.
  const { slot, holds, painted, unsupported } = useBoardSlot(
    ({ painted, once }) => {
      stageIt(false);
      if (!painted || !plan) return;
      if (judged) {
        direct(verdictShot());
        return;
      }
      const answer = plan.ways[0]!;
      const look = reveal([answer.points[0]!, answer.points.at(-1)!], {
        length: 2.6,
        then: null,
      });
      // The moves wait until the learner has seen where to go.
      if (picks.length === 0) gate.watchFirst("reveal");
      direct(once("showcase") ? showcase(look) : look);
    },
  );
  const gate = useBoardGate({
    shown: painted || unsupported,
    settled: block.settled || block.preview,
  });
  const q = useQuestion<string[]>({
    block,
    why,
    ready: (a) =>
      a !== null && plan !== null && planReady(plan, a) && gate.open,
    // Check drives the whole route; the verdict lands as the car arrives.
    revealAfter: (picks) => {
      if (!plan || lessMotion()) return 0;
      const route = routeOf(driven(plan, picks).edges);
      return Math.round((playSeconds(route) / checkRate(route)) * 1000 + 250);
    },
    judge: (picks) => {
      if (!plan) return { right: false };
      const verdict = judgePlan(plan, picks);
      switch (verdict.kind) {
        case "answer":
        case "also":
          return {
            right: true,
            message: "That reaches the green box by a correct way.",
          };
        case "longer":
          return {
            right: true,
            message:
              "A correct way, but clearly longer than the shortest one: it passes, a star down.",
          };
        case "wrong_parking":
          return {
            right: false,
            message:
              "That cuts through the parking. Parking is a last resort (Rule 3): another way is open.",
          };
        case "off":
          return { right: false, message: whyOff(plan, picks, verdict.at) };
      }
    },
    score: (misses) => {
      const base = pickScore(SHARES, misses);
      return longer.current ? Math.min(base, LONGER_CAP) : base;
    },
    reveal: "The shortest correct way, driven in gold.",
  });
  React.useLayoutEffect(() => {
    longer.current =
      plan !== null &&
      q.answer !== null &&
      judgePlan(plan, q.answer).kind === "longer";
  });

  const picks = React.useMemo(() => q.answer ?? [], [q.answer]);
  const offered = React.useMemo(
    () => (plan ? choices(plan, picks) : []),
    [plan, picks],
  );
  // Moves tried before and found off every way, from the same place: crossed out.
  const ruled = React.useMemo(() => {
    const out = new Set<string>();
    if (!plan) return out;
    for (const missed of q.missed) {
      const v = judgePlan(plan, missed);
      if (v.kind !== "off") continue;
      const key = missed[v.at];
      if (key) out.add(`${missed.slice(0, v.at).join(">")}|${key}`);
    }
    return out;
  }, [plan, q.missed]);

  // Try again keeps the moves that were still right: the learner fixes the
  // wrong one, not the lot (theory's `useKeepRightPicks`, for a route).
  const kept = React.useRef<string[] | null>(null);
  const { phase, answer: given, setAnswer } = q;
  React.useEffect(() => {
    if (!plan) return;
    if (phase === "wrong" && given) {
      const v = judgePlan(plan, given);
      kept.current = v.kind === "off" ? given.slice(0, v.at) : null;
    }
    if (phase === "answering" && given === null && kept.current) {
      const keep = kept.current;
      kept.current = null;
      if (keep.length > 0) setAnswer(keep);
    }
  }, [plan, phase, given, setAnswer]);

  const where = picks.join(">");
  const tiles = tileWords(offered);
  const judged = q.showAnswer;
  const wrong = q.wrongShown;
  const watching = q.phase === "watching";
  const ready = plan ? planReady(plan, picks) : false;
  const drawn = React.useMemo(
    () => (plan ? driven(plan, picks) : null),
    [plan, picks],
  );
  // A way driven from the "What if?" row, after the verdict.
  const [whatIf, setWhatIf] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!judged) setWhatIf(null);
  }, [judged]);

  // What the table shows: the learner's line and the car on it, the green
  // box, the answer once shown; the camera on the start and the green box
  // before the first move, then on the car and its next moves.
  const driveTo = React.useRef(0);
  const stageIt = React.useCallback(
    (drive: boolean) => {
      if (!plan || !drawn) return;
      const answer = plan.ways[0]!;
      const from = answer.points[0]!;
      const to = answer.points.at(-1)!;
      const other = whatIf === null ? null : (plan.ways[whatIf] ?? null);
      // Show me, or a way from "What if?": that way, driven from the start.
      const showing = other ?? (judged && q.shown ? answer : null);
      const lines: StageLine[] = [];
      if (showing) {
        lines.push({
          id: "answer",
          points: showing.points,
          color: showing.kind === "wrong_parking" ? WRONG : ROUTE_COLOR,
          width: 0.8,
        });
      } else if (judged && wrong) {
        lines.push({
          id: "answer",
          points: answer.points,
          color: ROUTE_COLOR,
          width: 0.8,
        });
      }
      if (drawn.points.length > 1 && !other) {
        lines.push({
          id: "plan",
          points: drawn.points,
          color: wrong ? WRONG : judged ? RIGHT : PLANNED,
          width: 0.9,
        });
      }
      const stage = useStage.getState();
      stage.show(lines, padBox(boxAround([to]), 4));
      if (showing) {
        stage.watch(routeOf(showing.edges), { from: START_IN });
        stage.setRate(RATE);
        if (drive) direct(chase());
        driveTo.current = 0;
      } else {
        // The car: on the start, or driving the move just picked.
        const route = routeOf(drawn.edges.length ? drawn.edges : answer.edges);
        const end = drawn.edges.length ? route.length : START_IN;
        const start = drive ? Math.min(driveTo.current, end) : end;
        stage.watch(route, { from: start });
        stage.setRate(RATE);
        if (start >= end) useStage.setState({ playing: false });
        // A move picked: the camera rides with the car as it drives it,
        // then hands back to the learner's seat to pick the next (below).
        else if (drive && !judged) direct(chase());
        driveTo.current = end;
      }
      const here = drawn.points.at(-1) ?? from;
      const ahead = offered.flatMap((m) => [
        m.edge.points[0]!,
        m.edge.points.at(-1)!,
      ]);
      flyTo(
        showing
          ? cameraOn([...showing.points, from, to])
          : judged || ready
            ? cameraOn([
                ...drawn.points,
                from,
                to,
                ...(wrong ? answer.points : []),
              ])
            : picks.length === 0
              ? cameraOn([from, to, ...ahead])
              : cameraOn([here, ...ahead]),
      );
    },
    [plan, drawn, judged, wrong, q.shown, offered, ready, picks.length, whatIf],
  );
  // The camera around the question: a look from the start to the green box
  // as it opens (the first car of the lesson turned round first), the
  // learner's seat while they pick, a hero shot when right, the whole way
  // from high when not.
  const verdictShot = React.useCallback((): Shot | null => {
    if (!plan || !drawn || !judged) return null;
    if (q.shown) return chase();
    return wrong ? reveal([...drawn.points, ...plan.ways[0]!.points]) : hero();
  }, [plan, drawn, judged, wrong, q.shown]);
  React.useEffect(() => {
    if (holds()) stageIt(true);
  }, [stageIt, holds]);
  // The verdict lands, or Try again: the camera with it (on the verdict
  // only: a pick changes the line, not the verdict).
  const verdictNow = React.useRef(verdictShot);
  React.useLayoutEffect(() => {
    verdictNow.current = verdictShot;
  });
  React.useEffect(() => {
    if (holds()) direct(verdictNow.current());
  }, [judged, wrong, holds]);
  // Check: the whole route driven from the start, the camera riding with
  // it, before the verdict lands.
  React.useEffect(() => {
    if (!watching || !plan || !holds()) return;
    const route = routeOf(driven(plan, picks).edges);
    const stage = useStage.getState();
    stage.watch(route, { from: START_IN });
    stage.setRate(checkRate(route));
    direct(chase());
    // On Check only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching]);
  // A drive over: back to the seat for the next move, or the hero shot
  // once the verdict is in (the drive on Check holds until it lands).
  const latest = React.useRef({ judged, watching });
  React.useLayoutEffect(() => {
    latest.current = { judged, watching };
  });
  React.useEffect(
    () =>
      useStage.subscribe((s, before) => {
        if (!before.playing || s.playing || !holds()) return;
        if (filming() !== "chase" || latest.current.watching) return;
        direct(latest.current.judged ? hero() : null);
      }),
    [holds],
  );

  if (!plan) return null;

  const pick = (key: string) => {
    if (q.locked) return;
    // `AnswerButton` sounds the tap.
    q.setAnswer([...picks, key]);
  };
  const undo = () => {
    if (q.locked || picks.length === 0) return;
    feel("tap", block.sound);
    driveTo.current = 0;
    q.setAnswer(picks.length > 1 ? picks.slice(0, -1) : null);
  };
  const stateOf = (key: string): AnswerState =>
    ruled.has(`${where}|${key}`) ? "ruled" : "idle";
  const replay = () => {
    const way = whatIf === null ? null : plan.ways[whatIf];
    const route = routeOf(
      (way ?? (q.shown ? plan.ways[0]! : null))?.edges ?? drawn?.edges ?? [],
    );
    if (route.length === 0) return;
    const stage = useStage.getState();
    const rate = stage.rate < RATE ? stage.rate : RATE;
    stage.watch(route, { from: START_IN });
    stage.setRate(rate);
    direct(chase());
  };
  const driveWay = (i: number) => {
    feel("flip", block.sound);
    setWhatIf(i);
  };

  // While the learner decides, the table says it is their turn.
  const ask: SceneAsk | null =
    block.active && !block.settled && q.phase === "answering" && gate.open
      ? {
          text: ready
            ? "Now tap Check below"
            : picks.length === 0
              ? "What's your first move?"
              : "Your next move: pick below",
          point: "down",
        }
      : null;
  const teaching = q.phase !== "answering";
  // The ways to try after the verdict: the answer first, then the others.
  const others = plan.ways.slice(0, 4).map((way, i) => ({ way, i }));

  return (
    <div className="lt-gap flex flex-col">
      <Prompt>{children ?? plan.ask}</Prompt>
      <BoardScene
        slotRef={slot}
        ask={ask}
        label={`The model town board: the car at its start and the green box to reach.${picks.length ? ` Moves so far: ${picks.length}.` : ""}`}
        top={
          <>
            <BoardCaption active={teaching} />
            {judged && block.active ? (
              <BoardControls replay={replay} rate={RATE} />
            ) : null}
          </>
        }
      >
        {/* Which move this is, and Undo, on the table's corners: they
            cost a small phone no row. */}
        {q.locked || !gate.open ? null : (
          <>
            <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-ink/80 px-2.5 py-1 text-[12.5px] font-semibold text-paper">
              {ready
                ? "Your route"
                : `${picks.length === 0 ? "First move" : `Move ${picks.length + 1}`}${tiles.atRoundabout ? ", at the roundabout" : ""}`}
            </span>
            {picks.length > 0 ? <UndoButton onClick={undo} /> : null}
          </>
        )}
      </BoardScene>
      {judged ? (
        block.active && others.length > 1 ? (
          <WhatIf
            ways={others.map(({ way, i }) => ({ i, words: WHAT_IF[way.kind] }))}
            driving={whatIf}
            onDrive={driveWay}
          />
        ) : null
      ) : q.locked ? null : ready ? (
        // The same words right or wrong: Check is where it is judged.
        <p className="lt-small m-0 min-h-11 text-ink-2">
          That's your route. Check it, or undo a move.
        </p>
      ) : (
        <GatedAnswers open={gate.open} reason={gate.reason ?? undefined}>
          <div
            role="group"
            aria-label={
              picks.length === 0
                ? "Your first move"
                : `Move ${picks.length + 1}`
            }
            className="grid grid-cols-2 gap-2"
          >
            {offered.map((m) => {
              const state = stateOf(m.key);
              return (
                <AnswerButton
                  key={m.key}
                  state={state}
                  disabled={q.locked || state === "ruled"}
                  onClick={() => pick(m.key)}
                  className="lt-tile px-3 py-2 text-left"
                >
                  <span className="leading-tight">{tiles.words(m)}</span>
                </AnswerButton>
              );
            })}
          </div>
        </GatedAnswers>
      )}
    </div>
  );
}

/**
 * "What if?": the board's other ways from this start, each driven on the
 * table at a tap (theory's `WhyScene`, on the one table there is).
 */
function WhatIf({
  ways,
  driving,
  onDrive,
}: {
  ways: { i: number; words: string }[];
  driving: number | null;
  onDrive: (i: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="lt-small m-0 font-semibold text-ink-2">
        What if? Tap a way to drive it.
      </p>
      <div role="group" className="flex flex-wrap gap-1.5">
        {ways.map((w) => (
          <Button
            key={w.i}
            type="button"
            size="sm"
            variant={driving === w.i ? "amber" : "paper"}
            aria-pressed={driving === w.i}
            onClick={() => onDrive(w.i)}
            className={cn("h-11 rounded-full px-3.5 text-[13.5px]")}
          >
            {w.words}
          </Button>
        ))}
      </div>
    </div>
  );
}

function UndoButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="paper"
      size="sm"
      onClick={onClick}
      // A 44px target on the table's corner (owner rule), drawn smaller.
      className="absolute top-1.5 right-1.5 h-11 min-w-11 rounded-full px-3 shadow-[0_2px_0_0_var(--color-paper-lip)]"
    >
      <Icon icon={ArrowLeftIcon} size={14} />
      Undo
    </Button>
  );
}
