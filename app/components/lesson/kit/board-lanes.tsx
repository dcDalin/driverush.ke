/**
 * `<BoardLanes lanes={4} lane={1} why="...">Which ways out?</BoardLanes>`:
 * the Model Town Board's roundabout, drawn flat. The learner taps every
 * legal way out of one approach lane; the answer draws each one round the
 * island. The options are the board trainer's own table
 * (`LANE_OPTIONS` in `app/lib/board/geometry.ts`, from Perez's tutorial and
 * the handbook, p. 13), so theory and the board can never disagree: the
 * "2.1.2.4" and "2.1.5" learners chant are just the number of options of
 * each lane.
 *
 * Kenya keeps left, so traffic goes round clockwise. A turn's degrees are
 * the ones schools count (left 90°, right 90°, back 180°, once round and
 * left 270°, once round and straight 360°).
 */
import * as React from "react";

import { type LaneRule, laneRules, type Turn } from "~/lib/board/geometry";
import { trueFalseScore } from "~/lib/lesson/score";

import { useBlock } from "../lesson-runtime";
import { AnswerButton, type AnswerState, Prompt } from "./parts";
import { useQuestion } from "./use-question";

/** Every way out a board lane could have, in the order schools say them. */
const WAYS: readonly {
  key: string;
  turn: Turn;
  degrees: number;
  label: string;
}[] = [
  { key: "straight-0", turn: "straight", degrees: 0, label: "Straight (0°)" },
  { key: "left-90", turn: "left", degrees: 90, label: "Left (90°)" },
  { key: "right-90", turn: "right", degrees: 90, label: "Right (90°)" },
  {
    key: "right-90-lane4",
    turn: "right",
    degrees: 90,
    label: "Right (90°), moving to lane 4",
  },
  { key: "back-180", turn: "back", degrees: 180, label: "Back (180°)" },
  {
    key: "left-270",
    turn: "left",
    degrees: 270,
    label: "Once round, then left (270°)",
  },
  {
    key: "straight-360",
    turn: "straight",
    degrees: 360,
    label: "Once round, then straight (360°)",
  },
];

/**
 * A way out's key. Lane 3 of the three-lane road has two right turns (into
 * lane 3, or moving to lane 4 first), so the second has its own.
 */
const keyOf = (
  rule: Pick<LaneRule, "turn" | "degrees" | "ring">,
  lanes: number,
) =>
  lanes === 3 && rule.turn === "right" && rule.ring === 4
    ? "right-90-lane4"
    : `${rule.turn}-${rule.degrees}`;

/** How far round the island each way goes (degrees, clockwise). */
const ROUND: Record<string, number> = {
  "left-90": 90,
  "straight-0": 180,
  "right-90": 270,
  "right-90-lane4": 270,
  "back-180": 360,
  "left-270": 450,
  "straight-360": 540,
};

export function BoardLanes({
  lanes,
  lane,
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
  const rules = laneRules(lanes, lane);
  const right = React.useMemo(
    () => new Set(rules.map((r) => keyOf(r, lanes))),
    [rules],
  );
  const ways = WAYS.filter((w) =>
    lanes === 4 ? w.key !== "right-90-lane4" : w.key !== "straight-360",
  );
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

  const stateOf = (key: string): AnswerState => {
    const on = picked.includes(key);
    if (q.showAnswer) {
      if (right.has(key)) return on ? "right" : "missed";
      return on ? "wrong" : "idle";
    }
    if (q.wrongShown && on && !right.has(key)) return "wrong";
    return on ? "picked" : "idle";
  };
  const drawn = q.showAnswer ? [...right] : picked;

  return (
    <div className="flex flex-col gap-4">
      <Roundabout
        lanes={lanes}
        lane={lane}
        ways={drawn}
        judged={q.showAnswer}
      />
      <Prompt>{children}</Prompt>
      <div role="group" className="grid gap-2 sm:grid-cols-2">
        {ways.map((w) => (
          <AnswerButton
            key={w.key}
            state={stateOf(w.key)}
            disabled={q.locked}
            onClick={() => toggle(w.key)}
          >
            {w.label}
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}

// ---- the drawing ------------------------------------------------------------

const SIZE = 320;
const C = SIZE / 2;
const ISLAND = 30;
const LANE_W = 16;
const ROAD_GREY = "#2b2d31";

/** Where the middle of roundabout lane `ring` runs (1 outermost). */
const ringRadius = (ring: number, rings: number) =>
  ISLAND + (rings - ring + 0.5) * LANE_W;

function Roundabout({
  lanes,
  lane,
  ways,
  judged,
}: {
  lanes: number;
  lane: number;
  ways: readonly string[];
  judged: boolean;
}) {
  const rings = 4;
  const outer = ISLAND + rings * LANE_W;
  const half = (lanes * LANE_W) / 2;
  // The approach comes up from the bottom; lane 1 is the left one.
  const laneX = (n: number) => C - half + (n - 0.5) * LANE_W;
  const rules = laneRules(lanes, lane);
  const head = `board-lanes-head${React.useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="mx-auto w-full max-w-[320px] rounded-soft border border-line bg-[#177a2e]"
      role="img"
      aria-label={`The model town board's roundabout, with a ${lanes}-lane road coming in from the bottom. Lane ${lane} is marked.`}
    >
      <defs>
        <marker
          id={head}
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="4"
          markerHeight="4"
          orient="auto-start-reverse"
        >
          <path d="M0 0 L10 5 L0 10 z" fill="context-stroke" />
        </marker>
      </defs>
      {/* the four roads */}
      {[0, 90, 180, 270].map((a) => (
        <rect
          key={a}
          x={C - half}
          y={C}
          width={lanes * LANE_W}
          height={C}
          fill={ROAD_GREY}
          transform={`rotate(${a} ${C} ${C})`}
        />
      ))}
      <circle cx={C} cy={C} r={outer} fill={ROAD_GREY} />
      {/* ring lane lines */}
      {Array.from({ length: rings - 1 }, (_, i) => (
        <circle
          key={i}
          cx={C}
          cy={C}
          r={ISLAND + (i + 1) * LANE_W}
          fill="none"
          stroke="#f4f4ee"
          strokeWidth="1"
          strokeDasharray="5 5"
          opacity="0.7"
        />
      ))}
      <circle
        cx={C}
        cy={C}
        r={ISLAND}
        fill="#177a2e"
        stroke="#e6b01c"
        strokeWidth="3"
      />
      {/* approach lane lines and numbers */}
      {Array.from({ length: lanes - 1 }, (_, i) => (
        <line
          key={i}
          x1={C - half + (i + 1) * LANE_W}
          x2={C - half + (i + 1) * LANE_W}
          y1={C + outer + 4}
          y2={SIZE}
          stroke="#f4f4ee"
          strokeWidth="1"
          strokeDasharray="6 5"
        />
      ))}
      {Array.from({ length: lanes }, (_, i) => (
        <g key={i}>
          <rect
            x={laneX(i + 1) - LANE_W / 2 + 1}
            y={SIZE - 26}
            width={LANE_W - 2}
            height={22}
            rx="2"
            fill={i + 1 === lane ? "#e6b01c" : "transparent"}
          />
          <text
            x={laneX(i + 1)}
            y={SIZE - 10}
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={i + 1 === lane ? "#16181d" : "#f4f4ee"}
          >
            {i + 1}
          </text>
        </g>
      ))}
      {/* the ways out, drawn */}
      {ways.map((key, i) => {
        const rule = rules.find((r) => keyOf(r, lanes) === key);
        const ring = rule?.ring ?? Math.min(rings, lane);
        return (
          <WayArrow
            key={key}
            startX={laneX(lane)}
            radius={ringRadius(ring, rings)}
            round={ROUND[key] ?? 0}
            colour={judged ? (rule ? "#f4f4ee" : "#ff6b5e") : "#e6b01c"}
            offset={i}
            head={head}
          />
        );
      })}
    </svg>
  );
}

/** A way out: up the lane, clockwise round the island, and off. */
function WayArrow({
  startX,
  radius,
  round,
  colour,
  offset,
  head,
}: {
  head: string;
  startX: number;
  radius: number;
  round: number;
  colour: string;
  offset: number;
}) {
  const r = radius + offset * 0.6;
  // Joins the ring at the bottom, goes round clockwise on screen.
  const at = (deg: number) => {
    const a = ((90 + deg) * Math.PI) / 180;
    return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
  };
  const steps = Math.max(2, Math.ceil(round / 15));
  const points = Array.from({ length: steps + 1 }, (_, i) =>
    at((round * i) / steps),
  );
  const outA = ((90 + round) * Math.PI) / 180;
  const off = [C + (r + 70) * Math.cos(outA), C + (r + 70) * Math.sin(outA)];
  const d = [
    `M ${startX.toFixed(1)} ${SIZE - 30}`,
    `L ${startX.toFixed(1)} ${(C + r + 8).toFixed(1)}`,
    ...points.map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`),
    `L ${off[0]!.toFixed(1)} ${off[1]!.toFixed(1)}`,
  ].join(" ");
  return (
    <path
      d={d}
      fill="none"
      stroke={colour}
      strokeWidth="2.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      markerEnd={`url(#${head})`}
      opacity="0.95"
    >
      <title>{`${round}° round`}</title>
    </path>
  );
}
