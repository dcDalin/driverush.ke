/**
 * `<LaneRoutes lanes={4} lane={1} why="...">Which ways out?</LaneRoutes>`,
 * also written `<BoardLanes>` (the same block, the same props and answers):
 * the Model Town Board's roundabout and one road into it, drawn from the
 * board's own paint (`fullBoardSvg`). The learner taps every legal way out
 * of one approach lane; each way picked draws itself on the board, a small
 * car driving it, and its angle sweeps round the island with the degrees
 * counting up. Checked, the pick draws first, then the right ones (wrong
 * in red). The options are the board trainer's own table (`LANE_OPTIONS`,
 * from Perez's tutorial and the handbook, p. 13), so theory and the board
 * can never disagree: "2124" and "215" are the counts of each lane's ways.
 *
 * Kenya keeps left: a car comes in on the left side of its road, goes
 * round clockwise, and leaves into the left side of the road out
 * (`lane-routes.test.ts` holds every line to it). With less motion the
 * finished drawing shows at once.
 */
import { fullBoardSvg, RING_R } from "@workspace/board-core/full-board";
import {
  ARMS,
  ISLAND_R,
  LANE_W,
  lanePoint,
} from "@workspace/board-core/geometry";
import { routeFromPoints } from "@workspace/board-core/network";
import { laneOptions } from "@workspace/board-core/route-demos";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { direct, roundabout } from "~/lib/board/director";
import { flyTo, type StageLine, useStage } from "~/lib/board/stage";
import {
  armFor,
  lineLength,
  pointAlong,
  rightWays,
  VIEWS,
  type WayLine,
  wayLine,
  WAYS,
  waysFor,
} from "~/lib/lesson/lane-routes";
import { trueFalseScore } from "~/lib/lesson/score";

import { BoardScene, useBoardGate } from "../board/board-scene";
import { useBoardSlot } from "../board/board-stage-host";
import { useBlock } from "../lesson-runtime";
import type { SceneAsk } from "../world3d/scene-cue";
import { GatedAnswers } from "./answer-gate";
import { AnswerButton, type AnswerState, Prompt } from "./parts";
import { useQuestion } from "./use-question";

export function LaneRoutes({
  lanes: lanesIn,
  lane: laneIn,
  why,
  predict,
  children,
}: {
  id: string;
  /** A guess before the teaching: not scored. */
  predict?: boolean;
  lanes: 3 | 4;
  lane: number;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const lanes = Number(lanesIn) === 3 ? 3 : 4;
  const lane = Number(laneIn);
  const right = React.useMemo(() => rightWays(lanes, lane), [lanes, lane]);
  const ways = waysFor(lanes);
  const q = useQuestion<string[]>({
    block,
    why,
    predict,
    choices: ways.length,
    ready: (a) => a !== null && a.length > 0,
    judge: (picked) => {
      const missing = [...right].filter((k) => !picked.includes(k));
      const extra = picked.filter((k) => !right.has(k));
      const name = (k: string) => WAYS.find((w) => w.key === k)?.label ?? k;
      return {
        right: predict ? true : missing.length === 0 && extra.length === 0,
        message:
          extra.length > 0
            ? `Lane ${lane} may not go ${extra.map(name).join(" or ").toLowerCase()}.`
            : missing.length > 0
              ? `Lane ${lane} also has: ${missing.map(name).join(", ").toLowerCase()}.`
              : `Lane ${lane} has ${right.size} option${right.size === 1 ? "" : "s"}.`,
      };
    },
    score: trueFalseScore,
  });
  const picked = q.answer ?? [];
  const toggle = (key: string) =>
    q.setAnswer(
      picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key],
    );
  // Try again keeps the right picks (theory's several-answer questions);
  // a way picked and found wrong stays crossed out.
  const keepRight = React.useRef<string[] | null>(null);
  const { phase, answer: given, setAnswer } = q;
  React.useEffect(() => {
    if (predict) return;
    if (phase === "wrong" && given) {
      keepRight.current = given.filter((k) => right.has(k));
    }
    if (phase === "answering" && given === null && keepRight.current) {
      const keep = keepRight.current;
      keepRight.current = null;
      if (keep.length > 0) setAnswer(keep);
    }
  }, [predict, phase, given, setAnswer, right]);
  const ruled = new Set(q.missed.flat().filter((k) => !right.has(k)));

  const stateOf = (key: string): AnswerState => {
    const on = picked.includes(key);
    if (predict) return on ? "picked" : "idle";
    if (q.showAnswer) {
      if (right.has(key)) return on ? "right" : "missed";
      return on ? "wrong" : "idle";
    }
    if (q.wrongShown && on && !right.has(key)) return "wrong";
    if (ruled.has(key)) return "ruled";
    return on ? "picked" : "idle";
  };

  // What the board draws, in order: the picks, then (once judged) the
  // right ways not picked. Judged is a new drawing from the start.
  const judged = q.showAnswer;
  const order = WAYS.map((w) => w.key);
  const pickedInOrder = order.filter((k) => picked.includes(k));
  const drawn = judged
    ? [
        ...pickedInOrder,
        ...order.filter((k) => right.has(k) && !picked.includes(k)),
      ]
    : pickedInOrder;
  // Picked: the house's blue. Judged: the right ways white, as the board
  // paints its own, a wrong pick red (also on a miss, before Try again).
  const colourOf = (key: string) =>
    (judged || q.wrongShown) && !right.has(key)
      ? "var(--color-danger)"
      : judged
        ? "#f4f4ee"
        : "var(--color-state-now)";

  // In the board course the ways are painted on the real 3D table (owner,
  // 2026-12-04: never a flat top-down board there); elsewhere, drawn flat.
  const drawnWays = drawn.map((key) => ({ key, colour: colourOf(key) }));
  // Picked from the learner's seat; once checked, the camera rises and
  // turns slowly round the roundabout over the ways painted on it.
  const table = useBoardSlot(({ painted }) => {
    paintWays(lanes, lane, drawnWays);
    if (painted) direct(judged ? roundabout(0.1) : null);
  });
  // The 3D table, unless this phone cannot draw it: then the flat board.
  const on3d = table.hosted && !table.unsupported;
  const gate = useBoardGate({
    shown: table.painted || table.unsupported,
    settled: block.settled || block.preview || !table.hosted,
  });
  React.useEffect(() => {
    if (table.holds()) paintWays(lanes, lane, drawnWays);
    // Repainted when what is drawn changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.holds, lanes, lane, drawn.join(), judged, q.wrongShown]);
  React.useEffect(() => {
    if (table.holds()) direct(judged ? roundabout(0.1) : null);
  }, [table, judged]);
  const last = drawn.at(-1);
  const lastWay = WAYS.find((w) => w.key === last);
  // The way just picked (or, judged, the last one painted) is driven round
  // the real roundabout by the playback car, as the flat board's car does.
  React.useEffect(() => {
    if (!on3d || !last || !table.holds()) return;
    const stage = useStage.getState();
    stage.watch(routeFromPoints(wayLine(lanes, lane, last).points));
    stage.setRate(1.6);
  }, [on3d, last, lanes, lane, judged, table]);

  const ask: SceneAsk | null =
    on3d && block.active && !block.settled && q.phase === "answering"
      ? {
          text:
            picked.length > 0
              ? "Pick every way, then Check"
              : `Lane ${lane}: tap every way out`,
          point: "down",
        }
      : null;

  return (
    <div className={cn("flex flex-col", on3d ? "lt-gap" : "gap-4")}>
      {on3d ? (
        <>
          <Prompt>{children}</Prompt>
          <BoardScene
            slotRef={table.slot}
            ask={ask}
            label={`The model town board's roundabout, with the ${lanes}-lane road coming in. Lane ${lane} is lit.${drawn.length ? ` Painted: ${drawn.map((k) => WAYS.find((w) => w.key === k)?.label ?? k).join(", ")}.` : ""}`}
          >
            {lastWay ? (
              <span
                key={lastWay.key}
                className="board-caption-pill pointer-events-none absolute top-2 left-2 rounded-full bg-ink/80 px-2.5 py-1 font-display text-[15px] font-bold text-paper tabular-nums"
              >
                {lastWay.degrees}° {lastWay.short.toLowerCase()}
              </span>
            ) : null}
          </BoardScene>
        </>
      ) : (
        <>
          <Board
            key={judged ? "judged" : "open"}
            lanes={lanes}
            lane={lane}
            ways={drawnWays}
            explain={judged}
          />
          <Prompt>{children}</Prompt>
        </>
      )}
      <GatedAnswers open={gate.open} reason={gate.reason ?? undefined}>
        <div
          role="group"
          className={cn(
            // Every tile the same height, whatever its words.
            "grid auto-rows-fr gap-2",
            // Two rows on a small phone, under the table.
            on3d ? "grid-cols-3" : "grid-cols-2",
          )}
        >
          {ways.map((w) => {
            const state = stateOf(w.key);
            return (
              <AnswerButton
                key={w.key}
                state={state}
                disabled={q.locked || state === "ruled"}
                onClick={() => toggle(w.key)}
                tile
                className={cn(
                  "px-2 py-2.5 sm:px-3",
                  // A short phone: two rows of ways under the table fit, each
                  // still a thumb's target.
                  on3d && "[@media(max-height:620px)]:py-1.5",
                )}
              >
                <span className="flex flex-col items-center gap-0.5 text-center">
                  <span className="font-display text-[1.15em] leading-none font-bold tabular-nums">
                    {w.degrees}°
                  </span>
                  <span className="lt-small leading-tight font-semibold text-balance opacity-80">
                    {w.short}
                  </span>
                </span>
              </AnswerButton>
            );
          })}
        </div>
      </GatedAnswers>
    </div>
  );
}

// ---- on the 3D table ---------------------------------------------------------

/** CSS colours as the table's lines take them (hex). */
const TABLE_COLOUR: Record<string, string> = {
  "var(--color-danger)": "#f87171",
  "var(--color-state-now)": "#4d8dff",
};

/**
 * The lane lit on the road in and each way drawn so far, painted on the
 * table, the camera on the roundabout and that road.
 */
function paintWays(
  lanes: number,
  lane: number,
  ways: readonly { key: string; colour: string }[],
) {
  const arm = armFor(lanes);
  const lines: StageLine[] = [
    {
      id: "lane",
      points: [
        lanePoint(arm, "approach", lane, RING_R + 1.5),
        lanePoint(arm, "approach", lane, 40),
      ],
      color: "#4d8dff",
      width: LANE_W * 0.9,
      opacity: 0.35,
    },
    ...ways.map((w) => ({
      id: w.key,
      points: wayLine(lanes, lane, w.key).points,
      color: TABLE_COLOUR[w.colour] ?? w.colour,
      width: 0.9,
    })),
  ];
  useStage.getState().show(lines);
  flyTo(VIEWS[arm]);
}

// ---- the drawing ------------------------------------------------------------

/** Which way the page is turned to see each road coming up from the bottom. */
const SEEN = { S: "south", W: "west" } as const;
const TURN = { S: 0, W: 270 } as const;
/** How fast a way draws, metres a second, and the longest and shortest it takes. */
const SPEED = 24;
const MIN_MS = 1200;
const MAX_MS = 3600;

const backgrounds = new Map<string, { svg: string; viewBox: string }>();
function background(arm: "S" | "W") {
  const cached = backgrounds.get(arm);
  if (cached) return cached;
  const svg = fullBoardSvg({ view: VIEWS[arm], seen: SEEN[arm] });
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 100 100";
  const made = { svg, viewBox };
  backgrounds.set(arm, made);
  return made;
}

const n = (v: number) => v.toFixed(2);
const pathOf = (line: WayLine) =>
  line.points
    .map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)} ${n(p.z)}`)
    .join(" ");

/** The turn's angle, drawn round the island from the way the car came in. */
function arcPath(a0: number, r: number, degrees: number, left: boolean) {
  const steps = Math.max(2, Math.ceil(degrees / 6));
  const parts: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = a0 + (left ? -1 : 1) * ((degrees * Math.PI) / 180) * (i / steps);
    parts.push(
      `${i === 0 ? "M" : "L"}${n(Math.cos(a) * r)} ${n(Math.sin(a) * r)}`,
    );
  }
  return parts.join(" ");
}

function useReducedMotion(): boolean {
  const [reduce, setReduce] = React.useState(false);
  React.useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(media.matches);
    const on = () => setReduce(media.matches);
    media.addEventListener("change", on);
    return () => media.removeEventListener("change", on);
  }, []);
  return reduce;
}

function Board({
  lanes,
  lane,
  ways,
  explain,
}: {
  lanes: number;
  lane: number;
  ways: { key: string; colour: string }[];
  /** Say how the way being drawn goes, in the trainer's words. */
  explain: boolean;
}) {
  const arm = armFor(lanes);
  const { svg, viewBox } = background(arm);
  const reduce = useReducedMotion();
  const head = `lane-routes-head${React.useId().replace(/:/g, "")}`;
  const lines = React.useMemo(
    () =>
      new Map(
        ways.map((w) => {
          const line = wayLine(lanes, lane, w.key);
          return [w.key, { line, length: lineLength(line.points) }] as const;
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lanes, lane, ways.map((w) => w.key).join()],
  );

  // How far each way has drawn (0 to 1); one at a time, in order.
  const [drawnShare, setDrawnShare] = React.useState<Record<string, number>>(
    {},
  );
  const keys = ways.map((w) => w.key).join();
  const shareNow = React.useRef(drawnShare);
  React.useLayoutEffect(() => {
    shareNow.current = drawnShare;
  });
  React.useEffect(() => {
    if (reduce) {
      setDrawnShare(Object.fromEntries(ways.map((w) => [w.key, 1])));
      return;
    }
    // Ways already drawn stay drawn; the rest draw one after another.
    const share: Record<string, number> = {};
    for (const w of ways) share[w.key] = shareNow.current[w.key] ?? 0;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const next = ways.find((w) => (share[w.key] ?? 0) < 1);
      if (!next) return;
      const length = lines.get(next.key)?.length ?? 40;
      const ms = Math.min(MAX_MS, Math.max(MIN_MS, (length / SPEED) * 1000));
      share[next.key] = Math.min(1, (share[next.key] ?? 0) + dt / ms);
      setDrawnShare({ ...share });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, reduce, lines]);

  // The way on the move, or the last one drawn.
  const moving = ways.find((w) => {
    const s = drawnShare[w.key] ?? 0;
    return s > 0 && s < 1;
  });
  const focus =
    moving ?? [...ways].reverse().find((w) => (drawnShare[w.key] ?? 0) >= 1);
  const focusLine = focus ? lines.get(focus.key)?.line : undefined;
  const focusShare = focus ? (drawnShare[focus.key] ?? 0) : 0;
  const degrees = focusLine ? Math.round(focusLine.degrees * focusShare) : null;
  const car =
    moving && focusLine ? pointAlong(focusLine.points, focusShare) : null;

  // The learner's lane, lit on the road in.
  const laneFrom = lanePoint(arm, "approach", lane, RING_R + 1.5);
  const laneTo = lanePoint(arm, "approach", lane, 40);
  // The angle's arc starts the way the car faces coming in.
  const inward = { x: -ARMS[arm].out.x, z: -ARMS[arm].out.z };
  const a0 = Math.atan2(inward.z, inward.x);
  const arcR = ISLAND_R - 0.9;
  const turnLeft = focusLine?.degrees === 90 && focus?.key === "left-90";
  const arc =
    focusLine && degrees ? arcPath(a0, arcR, degrees, turnLeft) : null;

  const how = React.useMemo(() => {
    if (!explain || !focusLine?.legal) return null;
    const option = laneOptions(arm, lane).find(
      (o) =>
        o.ringLane === focusLine.ring &&
        o.exitLane === focusLine.exit &&
        WAYS.find((w) => w.key === focusLine.key)?.turn === o.turn,
    );
    return option?.words ?? null;
  }, [explain, focusLine, arm, lane]);

  return (
    <figure className="m-0 flex flex-col items-center gap-2">
      <div
        className="relative mx-auto w-full max-w-[300px] overflow-hidden rounded-soft border border-line"
        style={{
          aspectRatio: `${VIEWS[arm].x1 - VIEWS[arm].x0} / ${VIEWS[arm].z1 - VIEWS[arm].z0}`,
        }}
      >
        <div
          aria-hidden
          className="absolute inset-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <svg
          viewBox={viewBox}
          className="absolute inset-0 block h-full w-full"
          role="img"
          aria-label={`The model town board's roundabout, with the ${lanes}-lane road coming in from the bottom. Lane ${lane} is lit.${ways.length ? ` Drawn: ${ways.map((w) => WAYS.find((x) => x.key === w.key)?.label ?? w.key).join(", ")}.` : ""}`}
        >
          <defs>
            <marker
              id={head}
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="3.2"
              markerHeight="3.2"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L10 5 L0 10 z" fill="context-stroke" />
            </marker>
          </defs>
          <g transform={`rotate(${TURN[arm]})`}>
            <line
              x1={n(laneFrom.x)}
              y1={n(laneFrom.z)}
              x2={n(laneTo.x)}
              y2={n(laneTo.z)}
              stroke="var(--color-state-now)"
              strokeWidth={LANE_W * 0.9}
              opacity="0.35"
            />
            {ways.map((w) => {
              const got = lines.get(w.key);
              if (!got) return null;
              const share = drawnShare[w.key] ?? 0;
              if (share <= 0) return null;
              return (
                <path
                  key={w.key}
                  d={pathOf(got.line)}
                  fill="none"
                  stroke={w.colour}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={`${n(got.length)} ${n(got.length)}`}
                  strokeDashoffset={n(got.length * (1 - share))}
                  markerEnd={share >= 1 ? `url(#${head})` : undefined}
                  opacity={moving && moving.key !== w.key ? 0.55 : 0.95}
                />
              );
            })}
            {arc ? (
              <path
                d={arc}
                fill="none"
                stroke="var(--color-amber)"
                strokeWidth="0.55"
                strokeLinecap="round"
                markerEnd={`url(#${head})`}
              />
            ) : null}
            {car ? (
              <g
                transform={`translate(${n(car.x)} ${n(car.z)}) rotate(${n((car.angle * 180) / Math.PI)})`}
              >
                <rect
                  x="-2.1"
                  y="-0.95"
                  width="4.2"
                  height="1.9"
                  rx="0.5"
                  fill="#e5243b"
                  stroke="#16181d"
                  strokeWidth="0.25"
                />
                <rect
                  x="0.5"
                  y="-0.7"
                  width="0.9"
                  height="1.4"
                  rx="0.2"
                  fill="#bcd6e6"
                />
              </g>
            ) : null}
          </g>
          {degrees !== null && focusLine ? (
            <text
              x="0"
              y="0.9"
              textAnchor="middle"
              fontSize="2.6"
              fontWeight="800"
              fill="#f4f4ee"
              className="font-display tabular-nums"
            >
              {degrees}°
            </text>
          ) : null}
        </svg>
      </div>
      {how ? (
        <figcaption
          className={cn("lt-small max-w-[300px] text-center text-ink-2")}
        >
          {how}
        </figcaption>
      ) : null}
    </figure>
  );
}
