/**
 * `<HeadlightReach id mode skills why>`: a dark road at night, your lights,
 * and your stopping distance laid over what they light. Drag the speed,
 * switch dipped and full beam, and see when you are driving faster than
 * you can see to stop ("overdriving your lights").
 *
 * - `mode="explore"` (default): try both beams and three speeds (not
 *   scored).
 * - `mode="challenge"`: dipped beam; pick the fastest speed that still
 *   stops inside the light, then Check (scored).
 *
 * The beam reaches are an illustration, labelled so (dipped about 40 m,
 * full about 100 m); the stopping distances are the stopping lab's
 * (`stopping.ts`). The rule they show: at night, drive so you can stop in
 * the distance you can see to be clear (handbook, p. 52).
 */
import * as React from "react";

import { Slider } from "~/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { trueFalseScore } from "~/lib/lesson/score";
import { stoppingDistance } from "~/lib/lesson/stopping";
import { cn } from "~/lib/utils";

import { Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { type Footer, useBlock } from "../lesson-runtime";

export type Beam = "dipped" | "full";
export const BEAM_METRES: Record<Beam, number> = { dipped: 40, full: 100 };
const SPEEDS = { min: 30, max: 110, step: 10 } as const;

/** The fastest speed (of the slider's) that stops within a beam. */
export function fastestInBeam(beam: Beam): number {
  let best: number = SPEEDS.min;
  for (let v = SPEEDS.min; v <= SPEEDS.max; v += SPEEDS.step) {
    if (stoppingDistance(v).total <= BEAM_METRES[beam]) best = v;
  }
  return best;
}

const W = 400;
const H = 120;
const ROAD_M = 115;
const U = (W - 40) / ROAD_M;
const NOSE = 34;

type Seen = { speeds: number[]; beams: Beam[] };

export function HeadlightReach({
  mode = "explore",
  why,
  children,
}: {
  id: string;
  mode?: "explore" | "challenge";
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const challenge = mode === "challenge";
  const [speed, setSpeed] = React.useState(challenge ? 80 : 60);
  const [beam, setBeam] = React.useState<Beam>("dipped");
  const [seen, setSeen] = React.useState<Seen>(
    () =>
      (block.savedState as Seen | undefined) ?? {
        speeds: [],
        beams: [],
      },
  );
  const stop = stoppingDistance(speed);
  const reach = BEAM_METRES[beam];
  const inside = stop.total <= reach;
  const best = fastestInBeam("dipped");

  // Explore: done after both beams and three speeds; its bar says so.
  const explored = seen.speeds.length >= 3 && seen.beams.length >= 2;
  const exploreFooter = React.useMemo<Footer | undefined>(
    () =>
      challenge
        ? undefined
        : {
            tone: "neutral",
            message: `Try both beams and three speeds (${Math.min(3, seen.speeds.length)} of 3 speeds).`,
          },
    [challenge, seen.speeds.length],
  );
  const q = useQuestion<number>({
    block,
    why,
    choices: 3,
    answeringFooter: exploreFooter,
    ready: (a) => a !== null,
    judge: (v) => ({
      right: v === best,
      message:
        v === best
          ? `At ${v} you stop in ${Math.round(stoppingDistance(v).total)} m, inside the ${BEAM_METRES.dipped} m your dipped lights show.`
          : v > best
            ? `At ${v} you need ${Math.round(stoppingDistance(v).total)} m to stop, but you only see ${BEAM_METRES.dipped} m. Anything in the dark beyond is hit before you stop.`
            : `${v} stops in time, but ${best} does too: you can go a little faster and still stop in what you see.`,
    }),
    score: trueFalseScore,
  });
  // A challenge's slider is its answer from the start.
  React.useEffect(() => {
    if (challenge && q.phase === "answering" && q.answer === null) {
      q.setAnswer(speed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge, q.phase, q.answer]);

  const { active, result, complete, save } = block;
  React.useEffect(() => {
    if (challenge || !active || result || !explored) return;
    complete(
      { score: 100, tries: 1, revealed: false },
      {
        tone: "neutral",
        title: "Speed against light.",
        message: `On dipped beam, anything over ${best} needs more road to stop than your lights show.`,
      },
    );
  }, [challenge, active, result, explored, best, complete]);

  const note = (next: { speed?: number; beam?: Beam }) => {
    const s = next.speed ?? speed;
    const b = next.beam ?? beam;
    const nextSeen: Seen = {
      speeds: seen.speeds.includes(s) ? seen.speeds : [...seen.speeds, s],
      beams: seen.beams.includes(b) ? seen.beams : [...seen.beams, b],
    };
    if (!challenge) {
      setSeen(nextSeen);
      save(nextSeen);
    } else q.setAnswer(s);
  };

  const shownBeam: Beam = challenge ? "dipped" : beam;
  const lit = BEAM_METRES[shownBeam] * U;
  const judged = challenge && q.showAnswer;
  const label = `A dark road. Your ${shownBeam} lights show ${BEAM_METRES[shownBeam]} metres; at ${speed} km/h you need ${Math.round(stop.total)} metres to stop.`;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="rounded-soft bg-[#0b1020] p-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full"
          role="img"
          aria-label={label}
        >
          <defs>
            <linearGradient id="hr-beam" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff6c8" stopOpacity="0.85" />
              <stop offset="0.8" stopColor="#fff6c8" stopOpacity="0.35" />
              <stop offset="1" stopColor="#fff6c8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="0" y="34" width={W} height="52" fill="#1b1e24" />
          {/* the light */}
          <path
            d={`M ${NOSE} 54 L ${NOSE + lit} ${shownBeam === "full" ? 36 : 44} L ${NOSE + lit} ${shownBeam === "full" ? 84 : 72} L ${NOSE} 66 Z`}
            fill="url(#hr-beam)"
          />
          {/* a man in dark clothes, 45 m on: seen only in the light */}
          <g
            transform={`translate(${NOSE + 45 * U} 60)`}
            opacity={45 <= BEAM_METRES[shownBeam] ? 1 : 0.08}
          >
            <circle cx="0" cy="-14" r="3" fill="#3b3f47" />
            <rect x="-3" y="-11" width="6" height="14" rx="2" fill="#2a2d33" />
          </g>
          {/* your car */}
          <rect
            x="6"
            y="52"
            width={NOSE - 6}
            height="16"
            rx="3"
            fill="#e6b01c"
          />
          {/* the stop, under the road */}
          <rect
            x={NOSE}
            y="94"
            height="8"
            width={stop.thinking * U}
            fill="#c9ced4"
          />
          <rect
            x={NOSE + stop.thinking * U}
            y="94"
            height="8"
            width={stop.braking * U}
            fill="#e5484d"
          />
          <line
            x1={NOSE + lit}
            x2={NOSE + lit}
            y1="30"
            y2="108"
            stroke="#fff6c8"
            strokeDasharray="3 3"
          />
          <text
            x={NOSE + lit + 3}
            y="30"
            fontSize="9"
            fill="#fff6c8"
            fontWeight="700"
          >
            {BEAM_METRES[shownBeam]} m lit
          </text>
        </svg>
        <p
          className={cn(
            "m-0 mt-2 text-[14px] font-semibold",
            inside || challenge ? "text-white" : "text-[#ff8a8f]",
          )}
        >
          {challenge && !judged
            ? `${speed} km/h on dipped beam.`
            : `At ${speed} you need ${Math.round(stop.total)} m to stop. ${
                stop.total <= BEAM_METRES[shownBeam]
                  ? "You stop inside the light."
                  : "That is past what your lights show."
              }`}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-bold text-ink">Speed</span>
          <span className="font-display text-[24px] leading-none font-semibold text-ink">
            {speed} <span className="text-[14px]">km/h</span>
          </span>
        </div>
        <Slider
          min={SPEEDS.min}
          max={SPEEDS.max}
          step={SPEEDS.step}
          value={[speed]}
          disabled={challenge && q.locked}
          thumbLabel="Speed in km/h"
          valueText={(v) => `${v} kilometres an hour`}
          onValueChange={([v]) => {
            if (v === undefined) return;
            setSpeed(v);
            note({ speed: v });
          }}
        />
      </div>
      {challenge ? null : (
        <ToggleGroup
          type="single"
          variant="outline"
          value={beam}
          onValueChange={(v) => {
            if (!v) return;
            setBeam(v as Beam);
            note({ beam: v as Beam });
          }}
          aria-label="Headlights"
          className="w-full"
        >
          <ToggleGroupItem value="dipped" className="flex-1">
            Dipped
          </ToggleGroupItem>
          <ToggleGroupItem value="full" className="flex-1">
            Full beam
          </ToggleGroupItem>
        </ToggleGroup>
      )}
      <p className="m-0 text-[12.5px] text-ink-2">
        An illustration: real headlights and stops depend on your car and the
        road.
      </p>
    </div>
  );
}
