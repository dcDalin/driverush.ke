/**
 * `<TriangleLab id skills why>Your car has broken down...</TriangleLab>`:
 * the learner's car is stuck in its lane just past a bend. They set how
 * far behind it and how far ahead of it the two warning triangles go, then
 * Place them: a car comes round the bend at 80 and either slows in good
 * time or meets the breakdown with almost no room.
 *
 * The law (Traffic Act s. 53(3)): two red reflecting triangles, not less
 * than 50 m away, one ahead and one behind. Right is both at 50 m or more.
 * The car's story: it sees the back triangle once round the bend (or
 * 20 m before it, where the triangle stands on the bend itself), reacts
 * in 1 s and brakes at 7 m/s² (an illustration, as the stopping lab).
 */
import * as React from "react";

import { Slider } from "~/components/ui/slider";
import { trueFalseScore } from "~/lib/lesson/score";

import { Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { SceneFlag } from "./street-art";
import { type Key, useTracks } from "./use-tracks";

/** The law's distance (m): at least this, ahead and behind. */
export const TRIANGLE_METRES = 50;

const W = 400;
const H = 190;
/** Scene units a metre. */
const U = 1.6;
/** Your car's back, on the road; behind is to the left. */
const CAR_X = 300;
const LANE_Y = 74;
const ROAD_TOP = 56;
const ROAD_BOTTOM = 128;
/** The straight behind your car, then the bend (radius, centre). */
const STRAIGHT_M = 35;
const BEND_R = 70;
const BEND_START_X = CAR_X - STRAIGHT_M * U;
const BEND_CENTRE = { x: BEND_START_X, y: LANE_Y + BEND_R };

/** A point `metres` behind your car's back, along your lane (and its bend). */
export function behindAt(metres: number): { x: number; y: number; r: number } {
  const d = metres * U;
  const straight = STRAIGHT_M * U;
  if (d <= straight) return { x: CAR_X - d, y: LANE_Y, r: 0 };
  const angle = (d - straight) / BEND_R; // radians round the bend
  if (angle > Math.PI / 2) {
    // Past the bend: the road runs straight down, out of the picture.
    return {
      x: BEND_CENTRE.x - BEND_R,
      y: BEND_CENTRE.y + (angle - Math.PI / 2) * BEND_R,
      r: 90,
    };
  }
  return {
    x: BEND_CENTRE.x - BEND_R * Math.sin(angle),
    y: BEND_CENTRE.y - BEND_R * Math.cos(angle),
    r: (angle * 180) / Math.PI,
  };
}

type Placed = { behind: number; ahead: number };

/** Where the car coming round the bend first sees a warning (m behind your car). */
export function warnedAt(behind: number): number {
  return behind <= STRAIGHT_M ? STRAIGHT_M : behind + 20;
}

/**
 * The car coming round the bend: 80 km/h, sees the warning, reacts in 1 s,
 * brakes at 7 m/s². Where it stops (m behind your car; below 0 it hit it).
 */
export function stopsAt(behind: number): number {
  const v = 80 / 3.6;
  const reactM = v * 1;
  const brakeM = (v * v) / (2 * 7);
  return warnedAt(behind) - reactM - brakeM;
}

const START_M = 150;

function approach(behind: number): { track: Key[]; seconds: number } {
  const v0 = 80 / 3.6;
  const ok = behind >= TRIANGLE_METRES;
  const warned = warnedAt(behind);
  const track: Key[] = [];
  let m = START_M;
  let v = v0;
  let t = 0;
  let seenAt: number | null = null;
  const step = 1 / 30;
  for (let i = 0; i < 400; i += 1) {
    const at = behindAt(Math.max(m, -20));
    // Passing: once slowed, it moves out round your car.
    const out = ok && m < 25 ? Math.min(1, (25 - m) / 15) * 22 : 0;
    track.push({
      t: Math.round(t * 100) / 100,
      x: at.x,
      y: at.y + out,
      r: m > STRAIGHT_M ? -at.r : 0,
    });
    if (seenAt === null && m <= warned) seenAt = t;
    const braking = seenAt !== null && t >= seenAt + 1;
    if (ok) {
      // Room enough: it eases down to 30 and goes by.
      if (braking && v > 8.3) v = Math.max(8.3, v - 3 * step);
    } else if (braking) v = Math.max(0, v - 7 * step);
    m -= v * step;
    t += step;
    if (!ok && (v <= 0 || m <= 1)) break;
    if (ok && m < -30) break;
  }
  const last = track.at(-1)!;
  track.push({ ...last, t: Math.round((t + 0.8) * 100) / 100 });
  return { track, seconds: t + 0.8 };
}

export function TriangleLab({
  why,
  children,
}: {
  id: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [placed, setPlaced] = React.useState<Placed>(
    () =>
      (block.savedState as { answer?: Placed } | undefined)?.answer ?? {
        behind: 15,
        ahead: 10,
      },
  );
  const q = useQuestion<Placed>({
    block,
    why,
    choices: 2,
    ready: (a) => a !== null,
    judge: (a) => {
      const short = [
        a.behind < TRIANGLE_METRES ? `behind (${a.behind} m)` : null,
        a.ahead < TRIANGLE_METRES ? `ahead (${a.ahead} m)` : null,
      ].filter(Boolean);
      const stop = stopsAt(a.behind);
      return {
        right: short.length === 0,
        message:
          short.length === 0
            ? "Both at 50 m or more: the car behind had room to see the warning and slow down."
            : a.behind < TRIANGLE_METRES
              ? `Too close ${short.join(" and ")}. ${
                  stop <= 0
                    ? "The car round the bend could not stop in time."
                    : `The car round the bend stopped only ${Math.round(stop)} m from yours.`
                } Each triangle goes at least 50 m away.`
              : `Too close ${short.join(" and ")}. Traffic from the front needs the same 50 m warning.`,
      };
    },
    revealAfter: (a) =>
      Math.round(Math.min(6, approach(a.behind).seconds) * 1000),
    score: trueFalseScore,
  });
  const set = (next: Placed) => {
    setPlaced(next);
    q.setAnswer(next);
  };
  React.useEffect(() => {
    if (q.answer === null && q.phase === "answering") q.setAnswer(placed);
    // Once on arrival: the sliders' start is an answer to check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.phase]);

  const watching = q.phase !== "answering";
  const shown = q.answer ?? placed;
  const drive = React.useMemo(() => approach(shown.behind), [shown.behind]);
  const move = useTracks(
    { car: drive.track },
    {
      duration: drive.seconds,
      run: `${shown.behind}-${q.checks}`,
      paused: !watching,
      finished: block.settled && !watching,
    },
  );
  const stop = stopsAt(shown.behind);
  const flag =
    watching && shown.behind < TRIANGLE_METRES
      ? {
          text: stop <= 0 ? "Crash" : "Near miss",
          at: Math.round(drive.seconds * 1000 - 900),
        }
      : null;
  const back = behindAt(shown.behind);
  const front = CAR_X + 26 + shown.ahead * U;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="relative overflow-hidden rounded-soft border border-line">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full bg-[#2f7d3a]"
          role="img"
          aria-label={`Your car, stopped in its lane just past a bend. A triangle ${shown.behind} metres behind it and one ${shown.ahead} metres ahead.`}
        >
          {/* the road: straight past your car, bending away behind it */}
          <path
            d={`M ${W + 10} ${(ROAD_TOP + ROAD_BOTTOM) / 2} L ${BEND_START_X} ${(ROAD_TOP + ROAD_BOTTOM) / 2} A ${BEND_R + (ROAD_BOTTOM - ROAD_TOP) / 2 - (LANE_Y - ROAD_TOP)} ${BEND_R + (ROAD_BOTTOM - ROAD_TOP) / 2 - (LANE_Y - ROAD_TOP)} 0 0 0 ${BEND_START_X - BEND_R - 9} ${H + 10}`}
            stroke="#3a3d42"
            strokeWidth={ROAD_BOTTOM - ROAD_TOP}
            fill="none"
          />
          {/* trees on the inside of the bend: why it hides what is past it */}
          {[
            [150, 150],
            [176, 128],
            [205, 168],
            [128, 178],
          ].map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="13"
              fill="#1f5c29"
              stroke="#174a20"
            />
          ))}
          {/* the centre line */}
          <line
            x1={BEND_START_X}
            x2={W}
            y1={(ROAD_TOP + ROAD_BOTTOM) / 2}
            y2={(ROAD_TOP + ROAD_BOTTOM) / 2}
            stroke="#f4f4ee"
            strokeDasharray="8 8"
            strokeWidth="1.5"
          />
          {/* your car, hazard lights on */}
          <g transform={`translate(${CAR_X} ${LANE_Y})`}>
            <rect
              x="0"
              y="-8"
              width="26"
              height="16"
              rx="3"
              fill="#e6b01c"
              stroke="#16181d"
            />
            <circle
              cx="1"
              cy="-7"
              r="2"
              className="animate-pulse"
              fill="#ffb224"
            />
            <circle
              cx="1"
              cy="7"
              r="2"
              className="animate-pulse"
              fill="#ffb224"
            />
          </g>
          {/* the triangles */}
          <Triangle x={back.x} y={back.y - 12} />
          <Triangle x={Math.min(W - 6, front)} y={LANE_Y - 12} />
          {/* the car coming round the bend */}
          <g ref={move.bind("car")} style={move.rest("car")}>
            <rect
              x="-13"
              y="-7"
              width="26"
              height="14"
              rx="3"
              fill="#c3c8cf"
              stroke="#16181d"
            />
          </g>
        </svg>
        {flag ? (
          <SceneFlag key={`f-${q.checks}`} delay={Math.max(0, flag.at)}>
            {flag.text}
          </SceneFlag>
        ) : null}
      </div>
      <Distance
        label="Triangle behind your car"
        value={placed.behind}
        max={100}
        disabled={q.locked}
        onChange={(behind) => set({ ...placed, behind })}
      />
      <Distance
        label="Triangle ahead of your car"
        value={placed.ahead}
        max={100}
        disabled={q.locked}
        onChange={(ahead) => set({ ...placed, ahead })}
      />
    </div>
  );
}

function Triangle({ x, y }: { x: number; y: number }) {
  return (
    <path
      transform={`translate(${x} ${y})`}
      d="M0 -7 L6.5 5 L-6.5 5 Z"
      fill="#e5484d"
      stroke="#ffffff"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  );
}

function Distance({
  label,
  value,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  disabled: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] font-bold text-ink">{label}</span>
        <span className="font-display text-[22px] leading-none font-semibold text-ink">
          {value} <span className="text-[14px]">m</span>
        </span>
      </div>
      <Slider
        min={0}
        max={max}
        step={5}
        value={[value]}
        disabled={disabled}
        thumbLabel={label}
        valueText={(v) => `${v} metres`}
        onValueChange={([v]) => {
          if (v !== undefined) onChange(v);
        }}
      />
    </div>
  );
}
