/**
 * The stopping-distance lab (lesson 6.2), a custom block, on the scenes'
 * stage (`iso-stage.tsx`): a speed slider, a
 * Brake button, and the road the car covers painted in two colours, grey
 * while the driver reacts and red while the brakes work.
 *
 * - `mode="explore"`: brake at three speeds of your choice (not scored).
 * - `mode="conditions"`: switch the road to wet and the tyres to worn, and
 *   watch which colour grows (not scored).
 * - `mode="challenge"`: a wet road and a matatu `hazardAt` metres ahead; pick
 *   a speed, then Brake. Hidden until you commit, so it is a real call.
 */
import "./stopping-distance-lab.css";

import * as React from "react";

import { Button } from "~/components/ui/button";
import { Slider } from "~/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { camera } from "~/lib/lesson/iso";
import { trueFalseScore } from "~/lib/lesson/score";
import {
  fastestSafe,
  stoppingDistance,
  type Surface,
  type Tyres,
} from "~/lib/lesson/stopping";
import { playSfx } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { Block, IsoStage, picturesOf, Thing, Vehicle } from "./iso-stage";
import { GRASS, KERB, PAVEMENT, TAR, WHITE } from "./street-art";

type Mode = "explore" | "conditions" | "challenge";

type LabState = {
  speed: number;
  surface: Surface;
  tyres: Tyres;
  /** Speeds braked at (explore), conditions tried, the challenge's misses. */
  tried: number[];
  changed: ("surface" | "tyres")[];
  braked: boolean;
  misses: number;
  phase: "trying" | "wrong" | "done";
};

const SPEEDS = [30, 40, 50, 60, 70, 80, 90, 100];
const ROAD_METRES = 110;

/**
 * The road is laid out on the flat as the drawing from above was (400 by
 * 70, the road at y 18 to 52), seen from in front on a longer slab, and
 * the picture cut to the 110 m the lab measures.
 */
const YAW = 0;
const FLAT = { x: -160, y: -70, w: 720, h: 150 };
const VIEW = (() => {
  const cam = camera(YAW);
  const [x0, y0] = cam.project(-4 - FLAT.x, 0 - FLAT.y);
  const [x1, y1] = cam.project(404 - FLAT.x, FLAT.h);
  return { x: x0, y: y0 - 46, w: x1 - x0, h: y1 + 12 - (y0 - 46) };
})();

/** Everything the lab draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  you: [0],
  matatu: [0],
  "house-a": [90],
  "house-c": [90],
  "tree-large": undefined,
  "tree-small": undefined,
  bush: undefined,
  lamp: [90],
});

/** The flat: grass, the road, raised pavements, the centre line. */
function Ground() {
  const left = FLAT.x;
  return (
    <g>
      <rect x={left} y={FLAT.y} width={FLAT.w} height={FLAT.h} fill={GRASS} />
      <rect x={left} y="18" width={FLAT.w} height="34" fill={TAR} />
      <Block
        x={left}
        y={8}
        w={FLAT.w}
        h={10}
        z={2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={left}
        y={52}
        w={FLAT.w}
        h={10}
        z={2}
        fill={PAVEMENT}
        side={KERB}
      />
      <line
        x1={left}
        y1="35"
        x2={left + FLAT.w}
        y2="35"
        stroke={WHITE}
        strokeDasharray="12 10"
        strokeWidth="2"
      />
    </g>
  );
}

/** Houses and trees behind the road, a bush or two in front. */
function Roadside() {
  return (
    <g>
      <Thing name="tree-large" x={-10} y={-8} size={0.8} />
      <Thing name="house-a" x={60} y={-14} size={0.62} />
      <Thing name="tree-small" x={128} y={-2} size={0.85} />
      <Thing name="house-c" x={196} y={-14} size={0.62} />
      <Thing name="lamp" x={262} y={8} size={0.8} />
      <Thing name="tree-large" x={318} y={-6} size={0.8} />
      <Thing name="house-a" x={384} y={-14} size={0.62} />
      <Thing name="bush" x={90} y={70} />
      <Thing name="bush" x={300} y={72} />
    </g>
  );
}

export function StoppingDistanceLab({
  mode = "explore",
  hazardAt = 30,
  why,
}: {
  id: string;
  mode?: Mode;
  hazardAt?: number;
  why?: string;
}) {
  const block = useBlock();
  const [s, setS] = React.useState<LabState>(
    () =>
      (block.savedState as LabState | undefined) ?? {
        speed: mode === "challenge" ? 80 : 50,
        surface: mode === "challenge" ? "wet" : "dry",
        tyres: "good",
        tried: [],
        changed: [],
        braked: false,
        misses: 0,
        phase: "trying",
      },
  );
  const { active, result, complete, setFooter, save, sound } = block;
  const stop = stoppingDistance(s.speed, s.surface, s.tyres);
  const stopsInTime = stop.total < hazardAt;
  const update = (next: LabState) => {
    setS(next);
    save(next);
  };

  const brake = React.useCallback(() => {
    if (sound) playSfx("whoosh");
    setS((prev) => {
      const next: LabState = {
        ...prev,
        braked: true,
        tried: prev.tried.includes(prev.speed)
          ? prev.tried
          : [...prev.tried, prev.speed],
      };
      save(next);
      return next;
    });
  }, [sound, save]);

  // Explore and conditions: done once the learner has seen enough.
  const explored =
    mode === "explore"
      ? s.tried.length >= 3
      : mode === "conditions"
        ? s.changed.length >= 2 && s.braked
        : false;

  React.useEffect(() => {
    if (!active || result || mode === "challenge") return;
    if (explored) {
      complete(
        { score: 100, tries: s.tried.length, revealed: false },
        {
          tone: "neutral",
          title: "Look at the two colours.",
          message:
            mode === "explore"
              ? "Both grew as you went faster. Which grew more?"
              : "The wet road and the worn tyres only stretched one colour.",
        },
      );
    } else {
      setFooter({
        tone: "neutral",
        message:
          mode === "explore"
            ? `Brake at three different speeds (${s.tried.length} of 3).`
            : "Switch the road and the tyres, then brake.",
      });
    }
  }, [active, result, mode, explored, s.tried.length, complete, setFooter]);

  // Challenge: Brake is the check.
  const judge = React.useCallback(() => {
    const next = { ...s, braked: true };
    if (stopsInTime) {
      cue(sound, "correct");
      update({ ...next, phase: "done" });
      complete(
        {
          score: trueFalseScore(s.misses),
          tries: s.misses + 1,
          revealed: false,
        },
        {
          tone: "right",
          title: "Stopped in time.",
          message: `You needed ${Math.round(stop.total)} m and had ${hazardAt}.`,
          why,
        },
      );
    } else {
      cue(sound, "wrong");
      update({ ...next, phase: "wrong", misses: s.misses + 1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, stopsInTime, stop.total, hazardAt, sound, complete, why]);

  React.useEffect(() => {
    if (!active || result || mode !== "challenge") return;
    if (s.phase === "trying") {
      setFooter({
        tone: "neutral",
        message: "Pick your speed, then brake.",
        primary: { label: "Brake", onClick: judge },
      });
    } else if (s.phase === "wrong") {
      const safe = fastestSafe(SPEEDS, hazardAt, s.surface, s.tyres);
      setFooter({
        tone: "wrong",
        title: "Too fast for this road.",
        message: `You needed ${Math.round(stop.total)} m. The matatu was ${hazardAt} m away.`,
        why,
        primary: {
          label: "Try again",
          onClick: () => update({ ...s, braked: false, phase: "trying" }),
        },
        secondary:
          s.misses >= 2 && safe
            ? {
                label: "Show me",
                onClick: () => {
                  update({ ...s, speed: safe, braked: true, phase: "done" });
                  complete(
                    { score: 0, tries: s.misses, revealed: true },
                    {
                      tone: "neutral",
                      title: "Here it is.",
                      message: `At ${safe} km/h on this road you stop in ${Math.round(stoppingDistance(safe, s.surface, s.tyres).total)} m.`,
                      why,
                    },
                  );
                },
              }
            : undefined,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, mode, s.phase, s.misses, judge]);

  const locked = !active || Boolean(result) || s.phase !== "trying";
  const show = s.braked || block.settled;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <IsoStage
          width={FLAT.w}
          height={FLAT.h}
          yaw={YAW}
          crop={VIEW}
          label={
            show
              ? `At ${s.speed} km/h the car travels ${Math.round(stop.thinking)} metres while you react and ${Math.round(stop.braking)} metres while it brakes.`
              : "The road ahead, with a matatu stopped on it."
          }
        >
          <g transform={`translate(${-FLAT.x} ${-FLAT.y})`}>
            <Ground />
            <Roadside />
            {/* the matatu */}
            {mode === "challenge" || hazardAt ? (
              <g
                transform={`translate(${(hazardAt / ROAD_METRES) * 400 + 8} 22)`}
              >
                <g transform="translate(17 8) scale(0.8)">
                  <Vehicle name="matatu" heading={0} braking />
                </g>
              </g>
            ) : null}
            {show ? (
              <g>
                <rect
                  key={`t-${s.speed}-${s.surface}-${s.tyres}`}
                  className="lab-bar"
                  x="8"
                  y="38"
                  height="10"
                  width={(stop.thinking / ROAD_METRES) * 392}
                  fill="#9aa0a6"
                />
                <rect
                  key={`b-${s.speed}-${s.surface}-${s.tyres}`}
                  className="lab-bar lab-bar-late"
                  x={8 + (stop.thinking / ROAD_METRES) * 392}
                  y="38"
                  height="10"
                  width={(stop.braking / ROAD_METRES) * 392}
                  fill="#e5484d"
                />
              </g>
            ) : null}
            {/* your car */}
            <g transform="translate(8 22)">
              <g transform="translate(13 7) scale(0.76)">
                <Vehicle name="you" heading={0} />
              </g>
            </g>
          </g>
        </IsoStage>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] font-semibold text-white">
          {show ? (
            <>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-[#9aa0a6]" />
                Thinking {Math.round(stop.thinking)} m
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-[#e5484d]" />
                Braking {Math.round(stop.braking)} m
              </span>
              <span
                className={cn(
                  "ml-auto",
                  hazardAt && !stopsInTime && "text-[#ff8a8f]",
                )}
              >
                Stops after {Math.round(stop.total)} m
              </span>
            </>
          ) : (
            <span>Matatu {hazardAt} m ahead. Wet road.</span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-bold text-ink">Speed</span>
          <span className="font-display text-[28px] leading-none font-semibold text-ink">
            {s.speed} <span className="text-[15px]">km/h</span>
          </span>
        </div>
        <Slider
          min={30}
          max={100}
          step={10}
          value={[s.speed]}
          disabled={locked && mode === "challenge"}
          thumbLabel="Speed in km/h"
          onValueChange={([v]) => {
            if (v === undefined) return;
            update({
              ...s,
              speed: v,
              braked: false,
            });
          }}
        />
      </div>

      {mode === "conditions" ? (
        <div className="grid grid-cols-2 gap-3">
          <ToggleGroup
            type="single"
            variant="outline"
            value={s.surface}
            disabled={!active}
            onValueChange={(v) => {
              if (!v) return;
              update({
                ...s,
                surface: v as Surface,
                changed: s.changed.includes("surface")
                  ? s.changed
                  : [...s.changed, "surface"],
              });
            }}
            aria-label="Road"
          >
            <ToggleGroupItem value="dry">Dry</ToggleGroupItem>
            <ToggleGroupItem value="wet">Wet</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            type="single"
            variant="outline"
            value={s.tyres}
            disabled={!active}
            onValueChange={(v) => {
              if (!v) return;
              update({
                ...s,
                tyres: v as Tyres,
                changed: s.changed.includes("tyres")
                  ? s.changed
                  : [...s.changed, "tyres"],
              });
            }}
            aria-label="Tyres"
          >
            <ToggleGroupItem value="good">Good tyres</ToggleGroupItem>
            <ToggleGroupItem value="worn">Worn</ToggleGroupItem>
          </ToggleGroup>
        </div>
      ) : null}

      {mode !== "challenge" ? (
        <Button
          type="button"
          variant="rush"
          size="lg"
          disabled={!active}
          onClick={brake}
        >
          Brake
        </Button>
      ) : null}
      <p className="m-0 text-[12.5px] text-ink-2">
        An illustration: real stopping depends on your car, tyres and road.
      </p>
    </div>
  );
}
