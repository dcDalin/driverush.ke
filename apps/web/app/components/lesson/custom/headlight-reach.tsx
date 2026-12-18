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
 *
 * Drawn in 3D at night (`SceneStage`, `light="night"`) on the labs' Kenyan
 * road (`world3d/lab-road.tsx`): your headlamps are real spotlights
 * (`world3d/headlights.tsx`) whose light ends at the beam's reach, the road
 * beyond falls into the dark, and the man walking 45 m on shows only when
 * the light reaches him. The stop is laid on your lane in strips.
 */
import { Slider } from "@workspace/ui/components/ui/slider";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { trueFalseScore } from "~/lib/lesson/score";
import { stoppingDistance } from "~/lib/lesson/stopping";

import { Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { type Footer, useBlock } from "../lesson-runtime";
import type { Shot } from "../world3d/camera";
import type { CastMember, StandingThing } from "../world3d/cast";
import type { RoadSignSpot } from "../world3d/chart-sign";
import { FogReach } from "../world3d/fog-reach";
import { Bulb, Glow, Headlamps } from "../world3d/headlights";
import {
  kenyanRoadside,
  labGround,
  type LabRoad,
  LANE_WIDTH,
  roadEdges,
  Roadside,
  RoadStrip,
  Words,
} from "../world3d/lab-road";
import { SceneStage } from "../world3d/scene-stage";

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

/**
 * The road at night, in metres (`metre` 1): your lane the far one (Kenya
 * keeps left), your car's nose at `NOSE`, every distance from there. A
 * trading centre further on, a man in dark clothes walking at the edge
 * of your lane 45 m ahead (lit only by full beam), a matatu coming the
 * other way far off.
 */
const ROAD: LabRoad = { length: 170, lane: 30 };
const EDGES = roadEdges(ROAD);
const NOSE = 12;
const TOWNS = [[NOSE + 78, NOSE + 120]] as const;
const ROADSIDE = kenyanRoadside(ROAD, -30, ROAD.length + 40, TOWNS, 5);
const GROUND = labGround(ROAD, TOWNS);
/**
 * The trading centre's 50 limit, 70 m on: past a dipped beam's reach, so
 * it shows on full beam only (its face throws the light back, as a real
 * sign's does).
 */
const SIGNS: RoadSignSpot[] = [
  // No caption: the beam is what shows it.
  { slug: "speed-limit", x: NOSE + 70, width: 0.75, caption: false },
];
const ONCOMING_X = NOSE + 150;
const still = (
  id: string,
  look: CastMember["look"],
  kind: CastMember["kind"],
  x: number,
  y: number,
  r: number,
): CastMember => ({
  id,
  look,
  kind,
  track: [
    { t: 0, x, y, r },
    { t: 1, x, y, r },
  ],
});
const CAST: CastMember[] = [
  still("you", { vehicle: "you" }, "car", NOSE - 2.3, ROAD.lane, 0),
  still(
    "matatu",
    { vehicle: "matatu" },
    "matatu",
    ONCOMING_X,
    EDGES.centre + 1.8,
    180,
  ),
];
const STANDING: StandingThing[] = [
  { name: "man-stand", x: NOSE + 45, y: EDGES.far + 0.7, heading: 0 },
];
const SHOT: Shot = {
  box: { x0: NOSE - 5, x1: NOSE + 46, z0: EDGES.far - 3, z1: EDGES.near + 3 },
  tall: 2,
  yaw: -72,
  pitch: 19,
  trim: 0.04,
};
const STILL = { key: "night", duration: 1, finished: true } as const;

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
  const judged = challenge && q.showAnswer;
  const label = `A dark road. Your ${shownBeam} lights show ${BEAM_METRES[shownBeam]} metres; at ${speed} km/h you need ${Math.round(stop.total)} metres to stop.`;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="flex flex-col gap-2 rounded-soft bg-[#0b1020] p-2">
        <SceneStage
          label={label}
          light="night"
          metre={1}
          shot={SHOT}
          ground={GROUND}
          cast={CAST}
          standing={STANDING}
          playback={STILL}
          className="border-transparent"
          extras={(clock, tier) => (
            <>
              <FogReach near={110} far={420} />
              <Roadside
                road={ROAD}
                items={ROADSIDE}
                tier={tier}
                clock={clock}
                night
                signs={SIGNS}
              />
              <Headlamps
                x={NOSE}
                z={ROAD.lane}
                beam={shownBeam}
                reach={BEAM_METRES[shownBeam]}
              />
              {/* the oncoming matatu's lamps, far off */}
              {[-0.7, 0.7].map((side) => (
                <Glow
                  key={side}
                  position={[ONCOMING_X - 2.6, 0.8, EDGES.centre + 1.8 + side]}
                  size={1.6}
                />
              ))}
              <Bulb position={[NOSE + 92, 2.6, EDGES.far - 6.4]} />
              {/* the stop, in your lane from your nose: grey while you
                  react, red while the brakes work */}
              <group key={`${speed}-${shownBeam}`}>
                <RoadStrip
                  clock={clock}
                  from={NOSE}
                  to={NOSE + stop.thinking}
                  z={ROAD.lane}
                  width={0.7}
                  colour="#c9ced4"
                  opacity={0.85}
                />
                <RoadStrip
                  clock={clock}
                  from={NOSE + stop.thinking}
                  to={NOSE + stop.total}
                  z={ROAD.lane}
                  width={0.7}
                  colour="#e5484d"
                  opacity={0.85}
                />
                {/* where the light ends */}
                <RoadStrip
                  clock={clock}
                  from={NOSE + BEAM_METRES[shownBeam] - 0.15}
                  to={NOSE + BEAM_METRES[shownBeam] + 0.15}
                  z={ROAD.lane}
                  width={LANE_WIDTH * 2}
                  colour="#fff6c8"
                  opacity={0.9}
                />
                <Words
                  text={`${BEAM_METRES[shownBeam]} m lit`}
                  x={NOSE + BEAM_METRES[shownBeam]}
                  z={EDGES.far - 0.5}
                  y={2.4}
                  size={1.6}
                />
              </group>
            </>
          )}
        />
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
