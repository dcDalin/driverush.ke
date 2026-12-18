/**
 * The pictures behind `<Hotspot>` in 3D: each scene in
 * `app/lib/lesson/hotspot-scenes.ts` as a small Kenyan street on the
 * shared stage, laid out in that scene's own units so its places sit
 * exactly where the data says, and the places themselves (`SpotTargets`):
 * a patch on the ground for each, tapped in the picture (R3F pointer
 * events), with a real button over its middle for a keyboard or a screen
 * reader (`SpotButton`, drawn into a layer outside the canvas).
 *
 * Kenya drives on the left: a car heading right (+x) is in the far lane.
 */
import { Html } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { HotspotSceneName, Spot } from "~/lib/lesson/hotspot-scenes";
import { KIND, POSE_STRIDE, restHeight } from "~/lib/lesson/sim/drive";

import type { Shot } from "./camera";
import type { CastMember, StandingThing } from "./cast";
import { type GroundSpec, slabHeightAt } from "./flat-ground";
import { PAINT, type PaintStroke, RoadText, zebraStrokes } from "./road-paint";
import { Acacias } from "./roadside";

export type HotspotWorld = {
  /** Scene units a metre. */
  metre: number;
  ground: GroundSpec;
  paint: readonly PaintStroke[];
  standing: readonly StandingThing[];
  cast: readonly CastMember[];
  shot: Shot;
  /** The scene's own things (boards, a kerb's paint, a petrol station). */
  Extras: () => React.ReactNode;
};

const still = (
  id: string,
  look: CastMember["look"],
  kind: CastMember["kind"],
  x: number,
  y: number,
  r: number,
  braking = false,
): CastMember => ({
  id,
  look,
  kind,
  track: [
    { t: 0, x, y, r },
    { t: 1, x, y, r },
  ],
  // Standing level on its springs, brake lamps lit if it is braking.
  pose: braking
    ? [0, 1].flatMap(() =>
        [restHeight(kind), 0, 0, 0, 0, 1].slice(0, POSE_STRIDE),
      )
    : undefined,
});

/** The shot of a whole scene, from your side of the road. */
const shotOf = (w: number, h: number, metre: number, tall: number): Shot => ({
  box: { x0: 0, x1: w / metre, z0: 0, z1: h / metre },
  tall,
  yaw: -14,
  pitch: 52,
  trim: 0,
});

const span = (x0: number, x1: number, y: number) => [
  { x: x0, y },
  { x: x1, y },
];

/** A painted board on two legs, its face to you (+z). Metres. */
function Board({
  x,
  z,
  w,
  h,
  legs,
  draw,
}: {
  x: number;
  z: number;
  w: number;
  h: number;
  legs: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}) {
  const texture = React.useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = Math.round((512 * h) / w);
    draw(c.getContext("2d")!, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
    // The drawing is fixed per board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h]);
  return (
    <group position={[x, 0, z]}>
      {[-w / 2 + 0.1, w / 2 - 0.1].map((lx) => (
        <mesh key={lx} position={[lx, (legs + h) / 2, -0.03]} castShadow>
          <boxGeometry args={[0.07, legs + h, 0.07]} />
          <meshStandardMaterial
            color="#8a9097"
            roughness={0.5}
            metalness={0.6}
          />
        </mesh>
      ))}
      <mesh position={[0, legs + h / 2, 0]} castShadow>
        <boxGeometry args={[w, h, 0.04]} />
        <meshStandardMaterial color="#9aa0a6" roughness={0.5} />
      </mesh>
      <mesh position={[0, legs + h / 2, 0.021]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={texture} roughness={0.6} />
      </mesh>
    </group>
  );
}

function bold(ctx: CanvasRenderingContext2D, px: number) {
  ctx.font = `800 ${px}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
}

/* ------------------------------------------------------------------ */
/* shop-street: a far pavement with a duka behind a grass verge edged   */
/* by a yellow kerb, a zebra, a parking bay cut into the pavement.      */

const SS = 9.9;
const shopStreet: HotspotWorld = {
  metre: SS,
  ground: {
    metre: SS,
    width: 400,
    height: 230,
    surfaces: [
      { kind: "earth", x: -150, y: 196, w: 700, h: 22 },
      { kind: "tar", x: -150, y: 92, w: 700, h: 90 },
      { kind: "tar", x: 294, y: 60, w: 92, h: 32 },
    ],
    slabs: [
      { x: -150, y: -10, w: 210, h: 102 },
      { x: 60, y: -10, w: 142, h: 68 },
      { x: 60, y: 58, w: 142, h: 34, kind: "grass" },
      { x: 202, y: -10, w: 92, h: 102 },
      { x: 294, y: -10, w: 92, h: 70 },
      { x: 386, y: -10, w: 164, h: 102 },
      { x: -150, y: 182, w: 700, h: 14 },
    ],
  },
  paint: [
    {
      points: span(-150, 206, 137),
      colour: "yellow",
      dash: [1.4, 1],
      width: 0.14,
    },
    {
      points: span(270, 550, 137),
      colour: "yellow",
      dash: [1.4, 1],
      width: 0.14,
    },
    ...zebraStrokes(216, 44, 92, 182, SS),
    // The bay's lines, and the yellow along the kerb's top.
    {
      points: [
        { x: 298, y: 92 },
        { x: 298, y: 64 },
        { x: 382, y: 64 },
        { x: 382, y: 92 },
      ],
      width: 0.18,
    },
    {
      points: [
        { x: 340, y: 64 },
        { x: 340, y: 92 },
      ],
      width: 0.18,
    },
    { points: span(60, 202, 90), colour: "yellow", width: 0.36, lift: 0.15 },
  ],
  standing: [
    { name: "block-b", x: 28, y: 30, heading: 90 },
    { name: "shop", x: 130, y: 30, heading: 90 },
    { name: "block-a", x: 248, y: 28, heading: 90 },
    { name: "block-b", x: 352, y: 28, heading: 90 },
    { name: "woman-stand", x: 210, y: 78, heading: 90 },
    { name: "man-stand", x: 150, y: 189, heading: 10 },
    { name: "bush", x: 64, y: 210 },
    { name: "bush", x: 330, y: 212 },
  ],
  cast: [
    still("you", { vehicle: "you" }, "car", 34, 114, 0),
    still("boda", { boda: true }, "boda", 330, 172, 0),
  ],
  shot: shotOf(400, 230, SS, 6),
  Extras: () => (
    <>
      <RoadText text="P" x={319 / SS} z={80 / SS} size={1.3} />
      {/* the kerb's face, painted yellow too */}
      <mesh position={[131 / SS, 0.075, 92 / SS + 0.002]}>
        <planeGeometry args={[142 / SS, 0.15]} />
        <meshStandardMaterial color={PAINT.yellow} roughness={0.7} />
      </mesh>
      <Acacias x0={-10} x1={46} z0={-22} z1={-8} count={7} seed={31} />
    </>
  ),
};

/* ------------------------------------------------------------------ */
/* keep-left: a two-way road, and you at a petrol station's way out,    */
/* about to turn left toward town (left of the picture).                */

const KL = 14;
const PUMP_ISLAND = { x: 400 / KL, z: 212 / KL };

function PetrolStation() {
  const white = React.useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#f1efe9", roughness: 0.6 }),
    [],
  );
  const red = React.useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#c8231c", roughness: 0.5 }),
    [],
  );
  return (
    <group>
      {/* the kiosk, white with a red band */}
      <mesh position={[279 / KL, 1.4, 223 / KL]} material={white} castShadow>
        <boxGeometry args={[18 / KL, 2.8, 38 / KL]} />
      </mesh>
      <mesh position={[279 / KL, 2.5, 223 / KL]} material={red}>
        <boxGeometry args={[18 / KL + 0.04, 0.35, 38 / KL + 0.04]} />
      </mesh>
      {/* a pump island with two pumps */}
      <mesh position={[PUMP_ISLAND.x, 0.1, PUMP_ISLAND.z]} material={white}>
        <boxGeometry args={[3.4, 0.2, 0.9]} />
      </mesh>
      {[-0.9, 0.9].map((dx) => (
        <group key={dx} position={[PUMP_ISLAND.x + dx, 0.2, PUMP_ISLAND.z]}>
          <mesh position={[0, 0.8, 0]} material={red} castShadow>
            <boxGeometry args={[0.6, 1.6, 0.45]} />
          </mesh>
          <mesh position={[0, 1.2, 0.23]}>
            <planeGeometry args={[0.4, 0.3]} />
            <meshStandardMaterial color="#1b1e24" roughness={0.3} />
          </mesh>
        </group>
      ))}
      <Board
        x={385 / KL}
        z={240 / KL}
        w={1.1}
        h={1.6}
        legs={1.2}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#c8231c";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#fff";
          bold(ctx, w * 0.26);
          ctx.fillText("FUEL", w / 2, h * 0.78);
          ctx.fillRect(w * 0.3, h * 0.18, w * 0.26, h * 0.4);
          ctx.fillRect(w * 0.56, h * 0.3, w * 0.12, h * 0.05);
        }}
      />
    </group>
  );
}

const keepLeft: HotspotWorld = {
  metre: KL,
  ground: {
    metre: KL,
    width: 400,
    height: 250,
    surfaces: [
      { kind: "earth", x: -200, y: 18, w: 800, h: 12 },
      { kind: "earth", x: -200, y: 190, w: 800, h: 12 },
      { kind: "tar", x: -200, y: 40, w: 800, h: 140 },
      { kind: "paving", x: 296, y: 180, w: 72, h: 80 },
      { kind: "paving", x: 368, y: 192, w: 120, h: 68 },
    ],
    slabs: [
      { x: -200, y: 28, w: 800, h: 12 },
      { x: -200, y: 180, w: 496, h: 12 },
      { x: 368, y: 180, w: 232, h: 12 },
    ],
  },
  paint: [
    {
      points: span(-200, 600, 110),
      colour: "yellow",
      dash: [1.15, 0.85],
      width: 0.16,
    },
    { points: span(-200, 600, 42.5), width: 0.12 },
    { points: span(-200, 600, 177.5), width: 0.12 },
  ],
  standing: [
    { name: "tree-large", x: 190, y: 6 },
    { name: "house-a", x: 262, y: -36, heading: 90 },
    { name: "tree-oak", x: 360, y: 8 },
    { name: "bush", x: 60, y: 222 },
    { name: "bush", x: 150, y: 232 },
    { name: "man-stand", x: 262, y: 200, heading: 60 },
  ],
  cast: [still("you", { vehicle: "you" }, "car", 332, 214, -90)],
  shot: shotOf(400, 250, KL, 4),
  Extras: () => (
    <>
      <PetrolStation />
      <Board
        x={118 / KL}
        z={34 / KL}
        w={2.6}
        h={0.9}
        legs={1.4}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1f6f4a";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 8;
          ctx.strokeRect(8, 8, w - 16, h - 16);
          ctx.fillStyle = "#fff";
          // An arrow to the left, then the word.
          ctx.beginPath();
          ctx.moveTo(w * 0.07, h / 2);
          ctx.lineTo(w * 0.2, h * 0.22);
          ctx.lineTo(w * 0.2, h * 0.38);
          ctx.lineTo(w * 0.33, h * 0.38);
          ctx.lineTo(w * 0.33, h * 0.62);
          ctx.lineTo(w * 0.2, h * 0.62);
          ctx.lineTo(w * 0.2, h * 0.78);
          ctx.closePath();
          ctx.fill();
          bold(ctx, h * 0.5);
          ctx.fillText("TOWN", w * 0.64, h * 0.54);
        }}
      />
      <Acacias x0={-6} x1={30} z0={-14} z1={-2} count={6} seed={41} />
    </>
  ),
};

/* ------------------------------------------------------------------ */
/* crossing-queue: a zebra, the traffic stopped just past it, and you   */
/* coming up to it.                                                     */

const CQ = 9.9;
const crossingQueue: HotspotWorld = {
  metre: CQ,
  ground: {
    metre: CQ,
    width: 400,
    height: 170,
    surfaces: [
      { kind: "earth", x: -150, y: 8, w: 700, h: 18 },
      { kind: "earth", x: -150, y: 144, w: 700, h: 18 },
      { kind: "tar", x: -150, y: 40, w: 700, h: 90 },
    ],
    slabs: [
      { x: -150, y: 26, w: 700, h: 14 },
      { x: -150, y: 130, w: 700, h: 14 },
    ],
  },
  paint: [
    {
      points: span(-150, 218, 85),
      colour: "yellow",
      dash: [1.4, 1],
      width: 0.14,
    },
    {
      points: span(286, 550, 85),
      colour: "yellow",
      dash: [1.4, 1],
      width: 0.14,
    },
    ...zebraStrokes(232, 40, 40, 130, CQ),
    {
      points: [
        { x: 224, y: 43 },
        { x: 224, y: 82 },
      ],
      width: 0.3,
    },
    {
      points: [
        { x: 280, y: 88 },
        { x: 280, y: 127 },
      ],
      width: 0.3,
    },
  ],
  standing: [
    { name: "tree-oak", x: 40, y: 6 },
    { name: "house-b", x: 150, y: -26, heading: 90 },
    { name: "woman-stand", x: 244, y: 33, heading: 90 },
    { name: "man-stand", x: 252, y: 31, heading: 120 },
    { name: "tree-small", x: 330, y: 8 },
    { name: "bush", x: 92, y: 156 },
    { name: "bush", x: 330, y: 158 },
  ],
  cast: [
    still("you", { vehicle: "you" }, "car", 96, 62, 0),
    still(
      "q1",
      { vehicle: "car-silver" },
      "car",
      278 + (KIND.car.length / 2) * CQ + 4,
      62,
      0,
      true,
    ),
    still(
      "q2",
      { vehicle: "car-white" },
      "car",
      278 + KIND.car.length * 1.5 * CQ + 14,
      62,
      0,
      true,
    ),
    still(
      "q3",
      { vehicle: "matatu" },
      "matatu",
      278 + (KIND.car.length * 2 + KIND.matatu.length / 2) * CQ + 24,
      62,
      0,
      true,
    ),
  ],
  shot: shotOf(400, 170, CQ, 4),
  Extras: () => (
    <>
      <Acacias x0={-8} x1={44} z0={-16} z1={-2} count={6} seed={51} />
    </>
  ),
};

export const HOTSPOT_WORLDS: Record<HotspotSceneName, HotspotWorld> = {
  "shop-street": shopStreet,
  "keep-left": keepLeft,
  "crossing-queue": crossingQueue,
};

/* ------------------------------------------------------------------ */
/* The places to tap.                                                   */

export type SpotState =
  "idle" | "picked" | "right" | "wrong" | "missed" | "ruled";

const LOOK: Record<SpotState, { fill: string; opacity: number; rim: string }> =
  {
    idle: { fill: "#ffffff", opacity: 0.24, rim: "#ffffff" },
    picked: { fill: "#2554d8", opacity: 0.42, rim: "#2554d8" },
    right: { fill: "#1e8449", opacity: 0.48, rim: "#1e8449" },
    wrong: { fill: "#e5243b", opacity: 0.48, rim: "#e5243b" },
    missed: { fill: "#1e8449", opacity: 0.26, rim: "#1e8449" },
    ruled: { fill: "#e5243b", opacity: 0.2, rim: "#e5243b" },
  };

/** A place on the ground: its patch, its rim, tapped in the picture. */
export function SpotPatch({
  box,
  world,
  state,
  onPick,
}: {
  box: Spot;
  world: HotspotWorld;
  state: SpotState;
  /** Null when it cannot be tapped (locked, ruled out). */
  onPick: (() => void) | null;
}) {
  const m = world.metre;
  const cx = (box.x + box.w / 2) / m;
  const cz = (box.y + box.h / 2) / m;
  const w = box.w / m;
  const h = box.h / m;
  const y = slabHeightAt(world.ground, cx, cz) + 0.05;
  const look = LOOK[state];
  const gl = useThree((s) => s.gl);
  const rim = 0.14;
  const edges: [number, number, number, number][] = [
    [0, -h / 2, w, rim],
    [0, h / 2, w, rim],
    [-w / 2, 0, rim, h],
    [w / 2, 0, rim, h],
  ];
  const tap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onPick?.();
  };
  return (
    <group position={[cx, y, cz]}>
      <mesh
        rotation-x={-Math.PI / 2}
        renderOrder={3}
        onClick={onPick ? tap : undefined}
        onPointerOver={() => {
          if (onPick) gl.domElement.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          gl.domElement.style.cursor = "";
        }}
      >
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial
          color={look.fill}
          transparent
          opacity={look.opacity}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {edges.map(([ex, ez, ew, eh], i) => (
        <mesh
          key={i}
          position={[ex, 0.01, ez]}
          rotation-x={-Math.PI / 2}
          renderOrder={4}
        >
          <planeGeometry args={[ew, eh]} />
          <meshBasicMaterial
            color={look.rim}
            transparent
            opacity={state === "idle" ? 0.85 : 1}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A place's button, over the middle of its patch, drawn into `layer` (a
 * layer over the picture, outside the canvas, so a screen reader and a
 * keyboard reach it).
 */
export function SpotAnchor({
  box,
  world,
  layer,
  children,
}: {
  box: Spot;
  world: HotspotWorld;
  layer: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const m = world.metre;
  const cx = (box.x + box.w / 2) / m;
  const cz = (box.y + box.h / 2) / m;
  return (
    <Html
      position={[cx, slabHeightAt(world.ground, cx, cz) + 0.2, cz]}
      center
      portal={layer as React.RefObject<HTMLElement>}
      zIndexRange={[5, 0]}
      style={{ pointerEvents: "auto" }}
    >
      {children}
    </Html>
  );
}
