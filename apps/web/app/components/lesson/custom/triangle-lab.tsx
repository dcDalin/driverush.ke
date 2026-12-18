/**
 * `<TriangleLab id skills why>Your car has broken down...</TriangleLab>`:
 * the learner's car is stuck in its lane just past a bend on a country
 * road. They set how far behind it and how far ahead of it the two warning
 * triangles go, then Place them: a car comes round the bend at 80 and
 * either slows in good time or meets the breakdown with almost no room.
 *
 * The law (Traffic Act s. 53(3)): two red reflecting triangles, not less
 * than 50 m away, one ahead and one behind. Right is both at 50 m or more.
 * The car's story: it sees the back triangle once round the bend (or
 * 20 m before it, where the triangle stands on the bend itself), reacts
 * in 1 s and brakes at 7 m/s² (an illustration, as the stopping lab).
 *
 * Drawn in 3D on the shared stage (`SceneStage`), in the lab's own units
 * (`U` a metre): tar with murram shoulders through dry grass, acacias and
 * bush inside the bend (why the bend hides what is past it), dukas past
 * your car, its hazard lights blinking, you on the verge.
 *
 * Each triangle can be dragged along the road in the picture (drei's
 * `DragControls`, owner 2026-12-04): back from your car, or on ahead of it.
 * Let go and it stays there, snapped to the sliders' steps (they move with
 * it); Check judges both, as before. The sliders stay, for a keyboard and a
 * screen reader.
 */
import { DragControls, Html } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Slider } from "@workspace/ui/components/ui/slider";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import { trueFalseScore } from "~/lib/lesson/score";
import type { Key } from "~/lib/lesson/sim/track";

import { Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { FACES_TRAFFIC, SceneBillboard } from "../world3d/brand-billboard";
import type { Shot } from "../world3d/camera";
import type { CastMember, StandingThing } from "../world3d/cast";
import type { GroundSpec, Pt } from "../world3d/flat-ground";
import { FogReach } from "../world3d/fog-reach";
import { type PaintStroke, RoadPaint } from "../world3d/road-paint";
import { Acacias } from "../world3d/roadside";
import { SceneFlag } from "../world3d/scene-flag";
import { SceneStage } from "../world3d/scene-stage";
import { WarningTriangle } from "../world3d/warning-triangle";

/** The law's distance (m): at least this, ahead and behind. */
export const TRIANGLE_METRES = 50;

/** Scene units a metre. */
const U = 1.6;
/** Your car's back, on the road; behind is to the left. */
const CAR_X = 300;
const LANE_Y = 74;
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

/** A lane's width (units). */
const LANE = 3.6 * U;
/** A car's length (m): its middle is half this behind its front. */
const CAR_M = 4.6;

/**
 * Across your lane toward the other one, `metres` behind your car (a unit
 * vector on the flat): the bend's centre side.
 */
function acrossAt(metres: number): Pt {
  const d = metres * U;
  const straight = STRAIGHT_M * U;
  if (d <= straight) return { x: 0, y: 1 };
  const angle = (d - straight) / BEND_R;
  if (angle > Math.PI / 2) return { x: 1, y: 0 };
  return { x: Math.sin(angle), y: Math.cos(angle) };
}

/** A point `metres` behind your car, `side` units across from your lane's middle. */
function roadAt(metres: number, side: number): Pt {
  const p = behindAt(metres);
  const a = acrossAt(metres);
  return { x: p.x + a.x * side, y: p.y + a.y * side };
}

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
    // `m` is its front: its middle is half a car further back.
    const at = behindAt(Math.max(m + CAR_M / 2, -20));
    // Passing: once slowed, it moves out round your car, into the other lane.
    const out = ok && m < 25 ? Math.min(1, (25 - m) / 15) * LANE : 0;
    track.push({
      t: Math.round(t * 100) / 100,
      x: at.x,
      y: at.y + out,
      r: 0,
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
  // Each key heads the way it goes next (round the bend, out round you).
  let heading = -90;
  for (let i = 0; i < track.length; i += 1) {
    const a = track[i]!;
    const b = track[i + 1];
    if (b && Math.hypot(b.x - a.x, b.y - a.y) > 0.01) {
      heading = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    }
    track[i] = { ...a, r: heading };
  }
  const last = track.at(-1)!;
  track.push({ ...last, t: Math.round((t + 0.8) * 100) / 100 });
  return { track, seconds: t + 0.8 };
}

/** The road, behind your car to well past it ahead (m behind, negative ahead). */
const ROAD_FROM = -150;
const ROAD_TO = 215;
const SHOULDER = 2.4 * U;

function band(near: number, far: number): Pt[] {
  const one: Pt[] = [];
  const two: Pt[] = [];
  for (let m = ROAD_FROM; m <= ROAD_TO; m += 2.5) {
    one.push(roadAt(m, near));
    two.push(roadAt(m, far));
  }
  return [...one, ...two.reverse()];
}

function along(side: number, from: number, to: number): Pt[] {
  const out: Pt[] = [];
  for (let m = from; m <= to; m += 2.5) out.push(roadAt(m, side));
  return out;
}

const GROUND: GroundSpec = {
  metre: U,
  width: 560,
  height: 360,
  surfaces: [
    // Murram shoulders under the tar, a little wider each side.
    {
      kind: "earth",
      points: band(-LANE / 2 - SHOULDER, LANE * 1.5 + SHOULDER),
    },
    { kind: "tar", points: band(-LANE / 2, LANE * 1.5) },
  ],
};

/** No overtaking on the bend: a solid centre line round it, broken on the straights. */
const BEND_FROM = STRAIGHT_M - 12;
const BEND_TO = STRAIGHT_M + (BEND_R * Math.PI) / 2 / U + 12;
const PAINT_STROKES: PaintStroke[] = [
  { points: along(LANE / 2, ROAD_FROM, BEND_FROM), dash: [3, 6] },
  { points: along(LANE / 2, BEND_FROM, BEND_TO), width: 0.14 },
  { points: along(LANE / 2, BEND_TO, ROAD_TO), dash: [3, 6] },
  {
    points: along(-LANE / 2 + 0.25 * U, ROAD_FROM, ROAD_TO),
    colour: "yellow",
    width: 0.14,
  },
  {
    points: along(LANE * 1.5 - 0.25 * U, ROAD_FROM, ROAD_TO),
    colour: "yellow",
    width: 0.14,
  },
];

/** Your car stands with its back at `CAR_X`, its hazard lights on. */
const YOUR_CAR: CastMember = {
  id: "you",
  look: { vehicle: "you" },
  kind: "car",
  track: [
    { t: 0, x: CAR_X + (CAR_M / 2) * U, y: LANE_Y, r: 0 },
    { t: 1, x: CAR_X + (CAR_M / 2) * U, y: LANE_Y, r: 0 },
  ],
  // Both sides at once, on its own lamps (`world3d/indicators.tsx`).
  signals: [
    { side: "left", from: 0, to: Infinity },
    { side: "right", from: 0, to: Infinity },
  ],
};

const still = (id: string, x: number, y: number, r: number): CastMember => ({
  id,
  look: { boda: true },
  kind: "boda",
  track: [
    { t: 0, x, y, r },
    { t: 1, x, y, r },
  ],
});

/** Past your car on the far side: dukas, their customers, a boda waiting. */
const STANDING: StandingThing[] = [
  { name: "shop", x: 342, y: 50, heading: 90 },
  { name: "block-a", x: 362, y: 48, heading: 90 },
  { name: "house-b", x: 392, y: 52, heading: 90 },
  { name: "woman-stand", x: 337, y: 63, heading: 100 },
  { name: "man-stand", x: 354, y: 64, heading: 70 },
  // You, off the road on the verge behind the car.
  { name: "man-stand", x: 290, y: 63.5, heading: 200 },
  // Inside the bend: why the car coming round it sees so little.
  { name: "tree-round", x: 214, y: 118 },
  { name: "tree-large", x: 228, y: 101 },
  { name: "tree-round", x: 200, y: 136 },
  { name: "bush", x: 236, y: 120 },
  { name: "bush", x: 210, y: 100 },
  { name: "bush", x: 222, y: 130 },
  { name: "tree-small", x: 246, y: 112 },
  { name: "bush", x: 196, y: 120 },
];

const SHOT: Shot = {
  box: { x0: 118, x1: 236, z0: 36, z1: 96 },
  tall: 3,
  yaw: -34,
  pitch: 36,
  trim: 0.1,
};

/** How much bigger than life the triangles are drawn, to read in a wide shot. */
const SHOWN = 2.6;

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
  // A triangle let go in the picture stays where it is, as a slider does:
  // the question asks for both triangles, then Check (judging on the first
  // let-go would mark the other one before the learner had moved it).
  const drop = set;
  React.useEffect(() => {
    if (q.answer === null && q.phase === "answering") q.setAnswer(placed);
    // Once on arrival: the sliders' start is an answer to check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.phase]);

  const watching = q.phase !== "answering";
  const shown = q.answer ?? placed;
  const drive = React.useMemo(() => approach(shown.behind), [shown.behind]);
  const cast = React.useMemo<CastMember[]>(
    () => [
      YOUR_CAR,
      {
        id: "car",
        look: { vehicle: "car-silver" },
        kind: "car",
        track: drive.track,
      },
      still("boda", 350, 66.5, 0),
    ],
    [drive.track],
  );
  const stop = stopsAt(shown.behind);
  const flag =
    watching && shown.behind < TRIANGLE_METRES
      ? { text: stop <= 0 ? "Crash" : "Near miss", at: drive.seconds - 0.9 }
      : null;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <SceneStage
        label={`Your car, stopped in its lane just past a bend, hazard lights on. A triangle ${shown.behind} metres behind it and one ${shown.ahead} metres ahead.`}
        metre={U}
        shot={SHOT}
        ground={GROUND}
        cast={cast}
        standing={STANDING}
        playback={{
          key: `${shown.behind}-${q.checks}`,
          duration: drive.seconds,
          paused: !watching,
          finished: block.settled && !watching,
        }}
        flag={flag}
        flagSlot={(f) => <SceneFlag delay={f.delay}>{f.text}</SceneFlag>}
        extras={(_clock, tier) => (
          <Roadside
            tier={tier}
            behind={shown.behind}
            ahead={shown.ahead}
            drag={
              q.locked || watching
                ? null
                : {
                    move: (side, m) => set({ ...placed, [side]: m }),
                    drop: (side, m) => drop({ ...placed, [side]: m }),
                  }
            }
          />
        )}
      />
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

export type Side = "behind" | "ahead";
export type Drag = {
  /** Dragged on to `m` metres (snapped to the sliders' steps). */
  move: (side: Side, m: number) => void;
  /** Let go at `m` metres. */
  drop: (side: Side, m: number) => void;
};

/** The sliders' range and steps (m). */
const MOST = 100;
const STEP_M = 5;
/** The triangles stand at the lane's edge (units across from its middle). */
const EDGE = -1.6 * U;

/** Where a triangle `m` metres from your car stands (units). */
export function triangleAt(side: Side, m: number): Pt {
  const at = Math.max(m, 0.8);
  return side === "behind"
    ? roadAt(at, EDGE)
    : { x: CAR_X + (CAR_M + at) * U, y: LANE_Y + EDGE };
}

/**
 * How far from your car a triangle dragged to `x` (units, along the road)
 * stands, snapped to the sliders' steps: straight ahead of the car, or
 * back round the bend behind it (the road's `x` falls steadily all the way
 * to the sliders' end, so it is found by halving).
 */
export function metresAt(side: Side, x: number): number {
  let m: number;
  if (side === "ahead") {
    m = (x - CAR_X) / U - CAR_M;
  } else {
    let lo = 0;
    let hi = MOST;
    for (let i = 0; i < 30; i += 1) {
      const mid = (lo + hi) / 2;
      if (triangleAt("behind", mid).x > x) lo = mid;
      else hi = mid;
    }
    m = (lo + hi) / 2;
  }
  return Math.min(MOST, Math.max(0, Math.round(m / STEP_M) * STEP_M));
}

const dragged = new THREE.Vector3();

/**
 * What a finger takes hold of: an unseen post 12 m across and 8 m tall
 * round the triangle, under its distance tag. In the scene's wide shot on
 * a phone a metre is about 2 px, so the triangle itself is too small for a
 * thumb; the tag over it is what a learner aims at. The two triangles
 * stand some 30 m apart, so their posts never meet. Not drawn (no draw
 * call); a ray still finds it.
 */
const GRIP = new THREE.CylinderGeometry(6, 6, 8, 16);
const GRIP_MATERIAL = new THREE.MeshBasicMaterial();

/**
 * A triangle that can be dragged along the road: drei's `DragControls` on
 * the ground's plane (`axisLock="z"`: across the picture, the y held at
 * the road by `dragLimits`), within the sliders' range. The triangle is
 * drawn where the run says it stands (round the bend too); the drag only
 * says how far along the road the finger is.
 */
export function DraggableTriangle({
  side,
  metres,
  drag,
  children,
}: {
  side: Side;
  metres: number;
  drag: Drag | null;
  children: React.ReactNode;
}) {
  const from = React.useRef({ x: 0, m: metres });
  const last = React.useRef(metres);
  const spot = triangleAt(side, metres);
  const here = spot.x / U;
  // How far the finger may go from where the triangle stands now (m on the
  // road's x): to the sliders' two ends.
  const ends = [triangleAt(side, 0).x / U, triangleAt(side, MOST).x / U];
  const limits: [[number, number], [number, number], undefined] = [
    [Math.min(...ends) - here, Math.max(...ends) - here],
    [0, 0],
    undefined,
  ];
  // A mouse over it is told it can be taken hold of.
  const gl = useThree((s) => s.gl);
  if (!drag) return <>{children}</>;
  return (
    <DragControls
      axisLock="z"
      autoTransform={false}
      dragLimits={limits}
      onDragStart={() => {
        from.current = { x: here, m: metres };
        last.current = metres;
      }}
      onDrag={(local) => {
        dragged.setFromMatrixPosition(local);
        const m = metresAt(side, (from.current.x + dragged.x) * U);
        if (m === last.current) return;
        last.current = m;
        drag.move(side, m);
      }}
      onDragEnd={() => drag.drop(side, last.current)}
    >
      <group
        onPointerOver={() => {
          gl.domElement.style.cursor = "grab";
        }}
        onPointerOut={() => {
          gl.domElement.style.cursor = "";
        }}
      >
        {children}
        <mesh
          geometry={GRIP}
          material={GRIP_MATERIAL}
          position={[here, 4, spot.y / U]}
          visible={false}
          dispose={null}
        />
      </group>
    </DragControls>
  );
}

/** The scene's own things: the paint, the acacias, the lamps, the triangles. */
function Roadside({
  tier,
  behind,
  ahead,
  drag,
}: {
  tier: BoardTier;
  behind: number;
  ahead: number;
  /** The triangles can be dragged (null once judged). */
  drag: Drag | null;
}) {
  // The back triangle at the lane's edge, facing the traffic it warns.
  const m = Math.max(behind, 0.8);
  const back = triangleAt("behind", behind);
  const toward = roadAt(m + 1, EDGE);
  const backFacing = Math.atan2(toward.y - back.y, toward.x - back.x);
  const front = triangleAt("ahead", ahead);
  const shadows = tier === "high";
  return (
    <>
      <FogReach near={160} far={520} />
      {/* The plain runs on to the haze. */}
      <mesh position={[170, -0.06, 90]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2400, 2400]} />
        <meshStandardMaterial color="#8c7a52" roughness={1} />
      </mesh>
      <RoadPaint strokes={PAINT_STROKES} metre={U} />
      {/* Acacias standing back in the grass, both sides of the road. */}
      <Acacias x0={150} x1={300} z0={14} z1={30} count={9} seed={3} />
      <Acacias x0={40} x1={98} z0={40} z1={150} count={7} seed={5} />
      <Acacias x0={128} x1={160} z0={112} z1={160} count={4} seed={8} />
      {/* A billboard on a plot past the trading centre ahead, facing the
          traffic coming along your lane, well clear of the bend. */}
      <SceneBillboard
        x={440 / U}
        z={40 / U}
        turn={FACES_TRAFFIC}
        scale={0.5}
        tier={tier}
      />
      <DraggableTriangle side="behind" metres={behind} drag={drag}>
        <WarningTriangle
          x={back.x / U}
          z={back.y / U}
          facing={backFacing}
          size={SHOWN}
          shadows={shadows}
        />
      </DraggableTriangle>
      <DraggableTriangle side="ahead" metres={ahead} drag={drag}>
        <WarningTriangle
          x={front.x / U}
          z={front.y / U}
          facing={0}
          size={SHOWN}
          shadows={shadows}
        />
      </DraggableTriangle>
      <Tag x={back.x / U} z={back.y / U} text={`${behind} m`} />
      <Tag x={front.x / U} z={front.y / U} text={`${ahead} m`} />
    </>
  );
}

/** A small label over a triangle: how far it stands from your car. */
function Tag({ x, z, text }: { x: number; z: number; text: string }) {
  return (
    <Html
      position={[x, 2.2, z]}
      center
      zIndexRange={[5, 0]}
      // The tag sits over the triangle: a press on it goes through to the
      // triangle's grip (`pointerEvents` only works in drei's transform mode).
      style={{ pointerEvents: "none" }}
    >
      <span
        aria-hidden
        className="pointer-events-none rounded-full bg-danger px-2 py-0.5 text-[12px] font-bold whitespace-nowrap text-danger-foreground shadow-sm"
      >
        {text}
      </span>
    </Html>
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
