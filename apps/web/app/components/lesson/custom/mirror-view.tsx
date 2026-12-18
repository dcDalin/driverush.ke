/**
 * `<MirrorView id at="right-blind" skills why>Which mirror shows the boda?</MirrorView>`:
 * your car on a Kenyan dual carriageway, seen from behind, heading up the
 * left lane (Kenya keeps left), with a boda boda on the murram shoulder (or
 * a car) somewhere behind or beside it. Tap a mirror to look in it: its
 * real view (a camera at the glass, `world3d/mirrors.tsx`) in its frame
 * over the picture, and its cone on the road; then say which one shows the
 * boda, or that none does and only a look over your shoulder will.
 *
 * Where it can be (`at`): `behind` (the inside mirror), `right-behind` and
 * `left-behind` (the door mirrors), `right-blind` and `left-blind` (beside
 * your back wheels: no mirror). Which mirror sees it is worked out from
 * the cones (`seenBy`), so the picture and the answer always agree.
 */
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import * as React from "react";

import { pickScore } from "~/lib/lesson/score";

import { AnswerButton, type AnswerState, Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { SceneBillboard } from "../world3d/brand-billboard";
import type { Shot } from "../world3d/camera";
import type { CastMember, StandingThing } from "../world3d/cast";
import type { GroundSpec } from "../world3d/flat-ground";
import {
  MirrorCone,
  MirrorHud,
  type MirrorRig,
  SeeCones,
} from "../world3d/mirrors";
import { type PaintStroke, RoadPaint } from "../world3d/road-paint";
import { Acacias } from "../world3d/roadside";
import { SceneStage } from "../world3d/scene-stage";

export type MirrorSpot =
  "behind" | "right-behind" | "left-behind" | "right-blind" | "left-blind";
export type Mirror = "inside" | "left" | "right";

/** Scene units a metre: the car is 46 long, as a car is 4.6 m. */
const UNIT = 10;
const CAR = { x: 110, y: 120, w: 22, l: 46 };
const MIRRORS: Record<
  Mirror,
  { x: number; y: number; aim: number; half: number }
> = {
  // aim: degrees from straight back, + to the car's right.
  inside: { x: CAR.x, y: CAR.y - 12, aim: 0, half: 11 },
  right: { x: CAR.x + CAR.w / 2 + 3, y: CAR.y - 10, aim: 15, half: 10 },
  left: { x: CAR.x - CAR.w / 2 - 3, y: CAR.y - 10, aim: -15, half: 10 },
};
const SPOTS: Record<MirrorSpot, { x: number; y: number }> = {
  behind: { x: CAR.x, y: 250 },
  "right-behind": { x: 172, y: 262 },
  "left-behind": { x: 78, y: 236 },
  "right-blind": { x: 146, y: 132 },
  "left-blind": { x: 80, y: 130 },
};
const NAME: Record<Mirror, string> = {
  inside: "The inside mirror",
  left: "The left door mirror",
  right: "The right door mirror",
};
const NONE = "None: only a look over my shoulder";

/**
 * The road, in the block's units: a dual carriageway up the picture (you
 * head up, -y), three lanes your way between a murram shoulder (where the
 * bodas ride) and a grass median, then the other side's three. Your lane
 * is the left one, 92 to 128.
 */
const ROAD = { from: -600, to: 900 } as const;
const LANES = [92, 128, 164, 200] as const;
const ONCOMING = [216, 252, 288, 324] as const;
const GROUND: GroundSpec = {
  metre: UNIT,
  width: 420,
  height: 1400,
  surfaces: [
    { kind: "earth", x: 58, y: ROAD.from, w: 36, h: ROAD.to - ROAD.from },
    { kind: "earth", x: 322, y: ROAD.from, w: 34, h: ROAD.to - ROAD.from },
    { kind: "tar", x: 92, y: ROAD.from, w: 108, h: ROAD.to - ROAD.from },
    { kind: "tar", x: 216, y: ROAD.from, w: 108, h: ROAD.to - ROAD.from },
  ],
  slabs: [
    {
      x: 200,
      y: ROAD.from,
      w: 16,
      h: ROAD.to - ROAD.from,
      height: 0.2,
      kind: "grass",
    },
  ],
};
const line = (x: number) => [
  { x, y: ROAD.from },
  { x, y: ROAD.to },
];
const PAINT_STROKES: PaintStroke[] = [
  { points: line(LANES[0] + 1.5), colour: "yellow", width: 0.15 },
  { points: line(LANES[1]), dash: [3, 6] },
  { points: line(LANES[2]), dash: [3, 6] },
  { points: line(LANES[3] - 1.5), width: 0.15 },
  { points: line(ONCOMING[0] + 1.5), width: 0.15 },
  { points: line(ONCOMING[1]), dash: [3, 6] },
  { points: line(ONCOMING[2]), dash: [3, 6] },
  { points: line(ONCOMING[3] - 1.5), colour: "yellow", width: 0.15 },
];

/** Dukas along both verges, behind you (in the mirrors) and ahead. */
const STANDING: StandingThing[] = [
  { name: "shop", x: 2, y: -160, heading: 0 },
  { name: "block-b", x: 0, y: -60, heading: 0 },
  { name: "shop", x: 2, y: 330, heading: 0 },
  { name: "house-a", x: 6, y: 470, heading: 0 },
  { name: "shop", x: 412, y: -120, heading: 180 },
  { name: "block-a", x: 414, y: 300, heading: 180 },
];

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

/** You, the one to find, and the traffic ahead (never in a mirror). */
function castFor(at: MirrorSpot, hazard: "boda" | "car"): CastMember[] {
  const spot = SPOTS[at];
  return [
    still("you", { vehicle: "you" }, "car", CAR.x, CAR.y, -90),
    hazard === "boda"
      ? still("hazard", { boda: true }, "boda", spot.x, spot.y, -90)
      : still("hazard", { vehicle: "car-grey" }, "car", spot.x, spot.y, -90),
    still("ahead", { vehicle: "matatu" }, "matatu", 146, -190, -90),
    still("ahead-2", { vehicle: "lorry" }, "lorry", 182, -420, -90),
    still("oncoming", { vehicle: "car-white" }, "car", 270, -300, 90),
    still("oncoming-2", { vehicle: "pickup" }, "car", 306, -40, 90),
  ];
}

/** Each mirror as a camera: at its glass, along its aim, its cone across. */
const RIGS: MirrorRig[] = (["left", "inside", "right"] as const).map((m) => {
  const mirror = MIRRORS[m];
  return {
    id: m,
    x: mirror.x / UNIT,
    z: mirror.y / UNIT,
    height: m === "inside" ? 1.25 : 1.02,
    aim: mirror.aim,
    half: mirror.half,
    tall: 14,
    down: 3,
    // The inside mirror looks out past the car's own back.
    near: m === "inside" ? (CAR.y + CAR.l / 2 - mirror.y) / UNIT + 0.3 : 0.3,
    place: m,
  };
});

/** From behind and above your car, the mirrors over the road ahead. */
const SHOT: Shot = {
  box: { x0: 5.6, x1: 22, z0: 2, z1: 27 },
  tall: 2,
  yaw: 8,
  pitch: 34,
  trim: 0.05,
};
const STILL = { key: "still", duration: 1, finished: true } as const;

/** The mirror whose view holds a point, if any. */
export function seenBy(point: { x: number; y: number }): Mirror | null {
  for (const name of ["inside", "right", "left"] as const) {
    const m = MIRRORS[name];
    const dx = point.x - m.x;
    const dy = point.y - m.y;
    if (dy <= 0) continue;
    const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
    // The inside mirror looks through the back window, past the car's body.
    if (Math.abs(angle - m.aim) <= m.half) return name;
  }
  return null;
}

const CHOICES: (Mirror | "none")[] = ["inside", "left", "right", "none"];

export function MirrorView({
  at,
  hazard = "boda",
  why,
  children,
}: {
  id: string;
  at: MirrorSpot;
  /** What is there: a boda boda (the usual one) or a car. */
  hazard?: "boda" | "car";
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const spot = SPOTS[at];
  const right = seenBy(spot) ?? "none";
  const rightAt = CHOICES.indexOf(right);
  const [looking, setLooking] = React.useState<Mirror[]>([]);
  const q = useQuestion<number>({
    block,
    why,
    choices: CHOICES.length,
    ready: (a) => a !== null,
    judge: (i) => {
      const pick = CHOICES[i];
      return {
        right: i === rightAt,
        message:
          right === "none"
            ? i === rightAt
              ? "It sits beside your back wheel, where no mirror reaches. That is the blind spot."
              : "Tap that mirror: its view misses the spot beside your back wheel. Only a look over your shoulder covers it."
            : i === rightAt
              ? `${NAME[right as Mirror]} shows it.`
              : pick === "none"
                ? `A mirror does show it: ${NAME[right as Mirror].toLowerCase()}. The blind spot is beside you, not far behind.`
                : `Not that one. ${NAME[right as Mirror]} shows it.`,
      };
    },
    score: (misses) => pickScore(CHOICES.length, misses),
  });
  const shown = q.showAnswer
    ? (["inside", "left", "right"] as Mirror[])
    : looking;

  const stateOf = (i: number): AnswerState => {
    const picked = q.answer === i;
    if (q.showAnswer) {
      if (i === rightAt) return picked ? "right" : "missed";
      return picked ? "wrong" : "idle";
    }
    if (q.missed.includes(i)) return "wrong";
    return picked ? "picked" : "idle";
  };

  const look = (m: Mirror) =>
    setLooking((was) =>
      was.includes(m) ? was.filter((x) => x !== m) : [...was, m],
    );

  return (
    <div className="flex flex-col gap-4">
      <SceneStage
        label={`Your car from behind, heading up the left lane of a dual carriageway, with a ${hazard === "boda" ? "boda boda" : "car"} behind or beside it. ${shown.length ? `Showing what ${shown.map((m) => NAME[m].toLowerCase()).join(", ")} sees.` : "Its three mirrors are over the picture."}`}
        metre={UNIT}
        shot={SHOT}
        ground={GROUND}
        cast={castFor(at, hazard)}
        standing={STANDING}
        playback={STILL}
        extras={(_clock, tier) => (
          <>
            <SeeCones />
            <RoadPaint strokes={PAINT_STROKES} metre={UNIT} />
            <Acacias x0={-40} x1={-6} z0={-60} z1={90} count={10} seed={21} />
            {/* A billboard on your verge, past the dukas ahead, facing the
                traffic coming up your side and turned in toward it. */}
            <SceneBillboard x={3} z={-24} turn={0.6} scale={0.55} tier={tier} />
            <Acacias x0={47} x1={75} z0={-60} z1={90} count={8} seed={22} />
            {shown.map((m) => (
              <MirrorCone
                key={m}
                rig={RIGS.find((r) => r.id === m)!}
                colour={m === "inside" ? "#7fb2ff" : "#ffd166"}
              />
            ))}
            <MirrorHud
              rigs={RIGS}
              shown={shown}
              onTap={q.showAnswer ? undefined : (id) => look(id as Mirror)}
            />
          </>
        )}
      />
      <ToggleGroup
        type="multiple"
        variant="outline"
        value={looking}
        onValueChange={(v) => setLooking(v as Mirror[])}
        aria-label="Look in a mirror"
        className="w-full"
      >
        {(["left", "inside", "right"] as const).map((m) => (
          <ToggleGroupItem key={m} value={m} className="flex-1">
            {m === "inside"
              ? "Inside mirror"
              : m === "left"
                ? "Left mirror"
                : "Right mirror"}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Prompt>{children}</Prompt>
      <div role="group" className="grid gap-2">
        {CHOICES.map((c, i) => (
          <AnswerButton
            key={c}
            state={stateOf(i)}
            disabled={q.locked || q.missed.includes(i)}
            onClick={() => q.setAnswer(i)}
          >
            {c === "none" ? NONE : NAME[c]}
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}
