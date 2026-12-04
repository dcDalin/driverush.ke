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
 * Built for a small phone: the table, the question and two rows of moves
 * fit above the step bar.
 */
import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { ArrowLeftIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import {
  chase,
  direct,
  filming,
  hero,
  reveal,
  type Shot,
  showcase,
} from "~/lib/board/director";
import { routeOf } from "~/lib/board/network";
import { ROUTE_COLOR } from "~/lib/board/route-demos";
import { flyTo, type StageLine, useStage } from "~/lib/board/stage";
import {
  choices,
  driven,
  judgePlan,
  LONGER_CAP,
  movesFrom,
  planFor,
  planReady,
  tileWords,
} from "~/lib/lesson/board-plan";
import { pickScore } from "~/lib/lesson/score";

import { feel } from "../feel";
import { AnswerButton, type AnswerState, Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { BoardSlot, boxAround, cameraOn, padBox } from "./board-frame";
import { useBoardSlot } from "./board-stage-host";

/** A wrong first move costs a share as a four-answer question does. */
const SHARES = 4;
/** The car stands a little way onto the board, as a drive starts. */
const START_IN = 6;
/** Twice the game's playback speed: a move takes a few seconds. */
const RATE = 2;
/** The learner's line on the table: picked, right, wrong. */
const PLANNED = "#4d8dff";
const RIGHT = "#f4f4ee";
const WRONG = "#f87171";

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
  // Judged longer: the score is capped, as a drive a star down.
  const longer = React.useRef(false);
  const q = useQuestion<string[]>({
    block,
    why,
    ready: (a) => a !== null && plan !== null && planReady(plan, a),
    judge: (picks) => {
      if (!plan) return { right: false };
      const verdict = judgePlan(plan, picks);
      longer.current = verdict.kind === "longer";
      const name = (key: string | undefined, at: number) =>
        key
          ? (movesFrom(driven(plan, picks.slice(0, at)).node).find(
              (m) => m.key === key,
            )?.label ?? "that move")
          : "that move";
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
              "That cuts through the parking area. Parking is a last resort (Rule 3): another way is open.",
          };
        case "off":
          return {
            right: false,
            message: `${name(picks[verdict.at], verdict.at)} takes you off every correct way to the green box.`,
          };
      }
    },
    score: (misses) => {
      const base = pickScore(SHARES, misses);
      return longer.current ? Math.min(base, LONGER_CAP) : base;
    },
    reveal: "The shortest correct way, painted in gold.",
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
  const where = picks.join(">");
  const tiles = tileWords(offered);
  const judged = q.showAnswer;
  const wrong = q.wrongShown;
  const ready = plan ? planReady(plan, picks) : false;
  const drawn = React.useMemo(
    () => (plan ? driven(plan, picks) : null),
    [plan, picks],
  );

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
      const lines: StageLine[] = [];
      if (judged && (wrong || q.shown)) {
        lines.push({
          id: "answer",
          points: answer.points,
          color: ROUTE_COLOR,
          width: 0.8,
        });
      }
      if (drawn.points.length > 1) {
        lines.push({
          id: "plan",
          points: drawn.points,
          color: wrong ? WRONG : judged ? RIGHT : PLANNED,
          width: 0.9,
        });
      }
      const stage = useStage.getState();
      stage.show(lines, padBox(boxAround([to]), 4));
      // The car: on the start, or driving the move just picked.
      const route = routeOf(drawn.edges.length ? drawn.edges : answer.edges);
      const end = drawn.edges.length ? route.length : START_IN;
      const start = drive ? Math.min(driveTo.current, end) : end;
      stage.watch(route, { from: start });
      stage.setRate(RATE);
      if (start >= end) useStage.setState({ playing: false });
      // A move picked: the camera rides with the car as it drives it, then
      // hands back to the learner's seat to pick the next (below).
      else if (drive && !judged) direct(chase());
      driveTo.current = end;
      const here = drawn.points.at(-1) ?? from;
      const ahead = offered.flatMap((m) => [
        m.edge.points[0]!,
        m.edge.points.at(-1)!,
      ]);
      flyTo(
        judged || ready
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
    [plan, drawn, judged, wrong, q.shown, offered, ready, picks.length],
  );
  // The camera around the question: a look from the start to the green box
  // as it opens (the first car of the lesson turned round first), the
  // learner's seat while they pick, a hero shot when right, the whole way
  // from high when not.
  const verdictShot = React.useCallback((): Shot | null => {
    if (!plan || !drawn || !judged) return null;
    return wrong ? reveal([...drawn.points, ...plan.ways[0]!.points]) : hero();
  }, [plan, drawn, judged, wrong]);
  const { slot, holds } = useBoardSlot(({ painted, once }) => {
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
    direct(once("showcase") ? showcase(look) : look);
  });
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
  // The move driven: back to the seat for the next.
  React.useEffect(
    () =>
      useStage.subscribe((s, before) => {
        if (before.playing && !s.playing && filming() === "chase" && holds()) {
          direct(null);
        }
      }),
    [holds],
  );

  if (!plan) return null;

  const pick = (key: string) => {
    if (q.locked) return;
    feel("tap", block.sound);
    q.setAnswer([...picks, key]);
  };
  const undo = () => {
    if (q.locked || picks.length === 0) return;
    driveTo.current = 0;
    q.setAnswer(picks.length > 1 ? picks.slice(0, -1) : null);
  };
  const stateOf = (key: string): AnswerState =>
    ruled.has(`${where}|${key}`) ? "ruled" : "idle";

  return (
    <div className="lt-gap flex flex-col">
      <Prompt>{children ?? plan.ask}</Prompt>
      <BoardSlot
        slotRef={slot}
        label={`The model town board: the car at its start and the green box to reach.${picks.length ? ` Moves so far: ${picks.length}.` : ""}`}
      >
        {/* Which move this is, and Undo, on the table's corners: they
            cost a small phone no row. */}
        {q.locked ? null : (
          <>
            <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-ink/80 px-2.5 py-1 text-[12.5px] font-semibold text-paper">
              {ready
                ? "Your route"
                : `${picks.length === 0 ? "First move" : `Move ${picks.length + 1}`}${tiles.atRoundabout ? ", at the roundabout" : ""}`}
            </span>
            {picks.length > 0 ? <UndoButton onClick={undo} /> : null}
          </>
        )}
      </BoardSlot>
      {q.locked && judged ? null : ready ? (
        // The same words right or wrong: Check is where it is judged.
        <p className="lt-small m-0 min-h-11 text-ink-2">
          That's your route. Check it, or undo a move.
        </p>
      ) : (
        <div
          role="group"
          aria-label={
            picks.length === 0 ? "Your first move" : `Move ${picks.length + 1}`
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
      )}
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
