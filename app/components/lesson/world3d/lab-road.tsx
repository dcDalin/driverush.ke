/**
 * The long straight Kenyan road the stopping and following labs drive on
 * (`StoppingDistanceLab`, `FollowingGapLab`), and the labs' own marks in
 * the scene:
 *
 *  - the road as data (`labGround`): tar, a broken yellow centre line,
 *    white edge lines, red murram shoulders with a ragged edge, a murram
 *    forecourt before each row of dukas, dry grass beyond;
 *  - the roadside (`kenyanRoadside`, drawn by `Roadside`): trading
 *    centres of dukas under mabati with people out front and a boda
 *    stage, streetlights through them, acacias in the dry grass between,
 *    bushes, a power line along the road reserve;
 *  - strips painted on the road that keep time with the car (`RoadStrip`:
 *    the thinking and braking distances), words over a spot (`Words`), a
 *    crate that falls and can be shoved (`Crate`), a roadside post to
 *    count from (`CountPost`), and the chart's own signs on the verge
 *    (`signs`, drawn by `chart-sign.tsx`);
 *  - a camera that rides along (`RideAlong`) and a sun whose shadows
 *    cover the whole shot (`ShotLight`).
 *
 * Metres on the flat: x along the road (you drive toward +x), z across it
 * (toward the camera). Your lane is the far one: Kenya keeps left.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import type { Track } from "~/lib/lesson/sim/track";

import { Boda, type Clock, SceneMetre } from "./actors";
import {
  BrandBillboard,
  FACES_TRAFFIC,
  useBillboardAd,
} from "./brand-billboard";
import { frame, isPerspective, type Shot } from "./camera";
import { type StandingThing, StandingView } from "./cast";
import { type PropName, PROPS } from "./catalog";
import { RoadSigns, type RoadSignSpot } from "./chart-sign";
import { Building, type BuildingKind, StreetLight } from "./dukas";
import type { GroundSpec, Pt, Surface } from "./flat-ground";
import { Prop } from "./props";
import { Acacias, PowerLine } from "./roadside";
import { emptyPose, poseAt } from "./sample";
import { LessonAdPlaces, placesForBuildings } from "./scene-ad";

export type LabRoad = {
  /** Metres of painted road, from x 0. */
  length: number;
  /** The middle of your lane (z, m). */
  lane: number;
};

export const LANE_WIDTH = 3.6;
/** Red murram beside the tar (m). */
const SHOULDER = 2.4;
/** From the tar's edge to a duka's wall (m): shoulder, forecourt, lean-to. */
const SET_BACK = SHOULDER + 5;
/** How far the tar runs on past each end (m), unpainted, so no edge shows. */
const RUN_ON = 120;

/** The road's edges and centre line (z, m). */
export function roadEdges(road: LabRoad) {
  const far = road.lane - LANE_WIDTH / 2;
  return { far, centre: far + LANE_WIDTH, near: far + 2 * LANE_WIDTH };
}

/** A number from 0 to 1 for each whole number, the same on every phone. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A strip from `z` outward (`side` -1: toward the far side), its outer edge ragged. */
function ragged(
  x0: number,
  x1: number,
  z: number,
  depth: number,
  side: 1 | -1,
  seed: number,
): Pt[] {
  // The inner edge along the tar, then the outer edge back, ragged.
  const outer: Pt[] = [];
  const step = 5;
  const count = Math.max(1, Math.ceil((x1 - x0) / step));
  for (let i = 0; i <= count; i += 1) {
    const d = depth * (0.82 + noise(seed + i) * 0.36);
    outer.push({ x: x1 - ((x1 - x0) * i) / count, y: z + side * d });
  }
  return [{ x: x0, y: z }, { x: x1, y: z }, ...outer];
}

export type Town = readonly [from: number, to: number];

/** The road as ground data (metres: `metre` 1). */
export function labGround(road: LabRoad, towns: readonly Town[]): GroundSpec {
  const { far, centre, near } = roadEdges(road);
  const x0 = -RUN_ON;
  const x1 = road.length + RUN_ON;
  const surfaces: Surface[] = [
    { kind: "grass", x: x0, y: far - 140, w: x1 - x0, h: near - far + 280 },
    {
      kind: "earth",
      points: ragged(x0, x1, far, SHOULDER, -1, 3),
    },
    {
      kind: "earth",
      points: ragged(x0, x1, near, SHOULDER * 0.8, 1, 11),
    },
    // Each trading centre's forecourt, beaten murram up to the dukas.
    ...towns.map(([a, b], i): Surface => ({
      kind: "earth",
      points: ragged(a - 6, b + 6, far, SET_BACK + 0.6, -1, 40 + i * 9),
    })),
    ...towns.map(([a, b], i): Surface => ({
      kind: "earth",
      points: ragged(a + 2, b - 4, near, SET_BACK + 0.6, 1, 70 + i * 9),
    })),
    { kind: "tar", x: x0, y: far, w: x1 - x0, h: near - far },
  ];
  return {
    metre: 1,
    width: road.length,
    height: near + 4,
    // Each lane's middle, where the oil band runs (`road-wear.ts`).
    lanes: [road.lane, road.lane + LANE_WIDTH].map((z) => [
      { x: 0, y: z },
      { x: road.length, y: z },
    ]),
    surfaces,
    paint: [
      // Edge lines a hand's width in from the tar's edges.
      {
        kind: "line",
        points: [
          { x: 0, y: far + 0.2 },
          { x: road.length, y: far + 0.2 },
        ],
        width: 0.12,
      },
      {
        kind: "line",
        points: [
          { x: 0, y: near - 0.2 },
          { x: road.length, y: near - 0.2 },
        ],
        width: 0.12,
      },
      {
        kind: "line",
        points: [
          { x: 0, y: centre },
          { x: road.length, y: centre },
        ],
        width: 0.14,
        colour: "yellow",
        dash: [3, 6],
      },
    ],
  };
}

export type RoadsideItem =
  | {
      kind: "building";
      building: BuildingKind;
      x: number;
      seed: number;
      /** Across the road from your lane, its front turned to the road. */
      near?: boolean;
    }
  | { kind: "lamp"; x: number }
  | { kind: "prop"; name: PropName; x: number; z: number; heading?: number }
  | { kind: "acacias" | "acacias-near"; x0: number; x1: number; seed: number }
  | { kind: "power"; x0: number; x1: number }
  | {
      kind: "person";
      name: StandingThing["name"];
      x: number;
      z: number;
      heading?: number;
    }
  | { kind: "boda"; x: number; z: number; heading: number }
  /** A goat, hen, donkey, water tank or mabati fence (`verge-life.tsx`). */
  | {
      kind: "thing";
      name: "goat" | "chicken" | "donkey" | "water-tank" | "mabati-rust";
      x: number;
      z: number;
      heading?: number;
    }
  /** A roadside billboard set back in the grass (`brand-billboard.tsx`). */
  | { kind: "billboard"; x: number; brand: "school" | "driverush" };

/**
 * A Kenyan roadside from `from` to `to` (m): in each town a row of dukas
 * (and a block) on the far side behind a murram forecourt, streetlights,
 * people out front and a boda stage, and a shorter row across the road;
 * between towns, acacias set back in the grass and bushes on both sides.
 * The camera looks along the road from behind, so nothing stands between
 * it and the road.
 */
export function kenyanRoadside(
  road: LabRoad,
  from: number,
  to: number,
  towns: readonly Town[],
  seed = 1,
): RoadsideItem[] {
  const { far, near } = roadEdges(road);
  const items: RoadsideItem[] = [];
  const inTown = (x: number) =>
    towns.some(([a, b]) => x > a - 10 && x < b + 10);
  towns.forEach(([a, b], t) => {
    let i = 0;
    for (let x = a; x < b - 4; i += 1) {
      const n = noise(seed * 31 + t * 7 + i);
      const building: BuildingKind =
        i % 4 === 2 ? "block" : n < 0.15 ? "house" : "duka";
      items.push({
        kind: "building",
        building,
        x: x + 5,
        seed: seed * 97 + t * 13 + i,
      });
      x += 11 + n * 3;
    }
    // A shorter row across the road, facing it.
    i = 0;
    for (let x = a + 8; x < b - 10; i += 1) {
      const n = noise(seed * 43 + t * 5 + i);
      items.push({
        kind: "building",
        building: n < 0.3 ? "house" : "duka",
        x: x + 5,
        seed: seed * 89 + t * 11 + i + 50,
        near: true,
      });
      x += 13 + n * 8;
    }
    for (let x = a + 4; x < b; x += 28) items.push({ kind: "lamp", x });
    // People out front, and two bodas waiting for a fare.
    const front = far - SET_BACK + 2.2;
    items.push(
      {
        kind: "person",
        name: "man-stand",
        x: a + 9,
        z: front,
        heading: 70,
      },
      {
        kind: "person",
        name: "woman-stand",
        x: a + (b - a) * 0.55,
        z: front + 0.8,
        heading: 100,
      },
      { kind: "boda", x: b - 6, z: far - 1.3, heading: 65 },
      { kind: "boda", x: b - 4.6, z: far - 1.5, heading: 75 },
      // A trading centre's own life (`verge-life.tsx`): a water tank on
      // its stand behind the second duka, hens in the forecourt, a donkey
      // tethered past the boda stage, a rusted mabati fence round a plot
      // behind the near row.
      {
        kind: "thing",
        name: "water-tank",
        x: a + 19,
        z: far - SET_BACK - 9,
      },
      {
        kind: "thing",
        name: "chicken",
        x: a + 15,
        z: front + 0.6,
        heading: 30,
      },
      {
        kind: "thing",
        name: "chicken",
        x: a + 15.8,
        z: front + 1.1,
        heading: 160,
      },
      { kind: "thing", name: "donkey", x: b + 3, z: front - 0.4, heading: 100 },
      {
        kind: "thing",
        name: "mabati-rust",
        x: b - 12,
        z: near + SET_BACK + 8,
      },
    );
  });
  for (let x = from, i = 0; x < to; i += 1) {
    const n = noise(seed * 53 + i);
    if (!inTown(x)) {
      if (i % 3 === 1) {
        items.push({
          kind: "prop",
          name: "bush",
          x: x + 6,
          z: far - SHOULDER - 1.5 - n,
        });
      }
    }
    if (i % 2 === 0) {
      items.push({
        kind: "prop",
        name: "bush",
        x: x + 3 + n * 6,
        z: near + SHOULDER + 1 + n * 3,
      });
    }
    x += 13 + n * 11;
  }
  // Acacias standing back in the dry grass between the towns, and the
  // power line along the road reserve.
  const gaps: [number, number][] = [];
  let at = from;
  for (const [a, b] of [...towns].sort((p, q) => p[0] - q[0])) {
    if (a - 12 > at) gaps.push([at, a - 12]);
    at = Math.max(at, b + 12);
  }
  if (to > at) gaps.push([at, to]);
  gaps.forEach(([a, b], i) =>
    items.push(
      { kind: "acacias", x0: a, x1: b, seed: seed * 17 + i },
      { kind: "acacias-near", x0: a, x1: b, seed: seed * 23 + i },
    ),
  );
  // A pair of goats grazing on the near verge between the towns.
  const open = gaps.find(([a, b]) => b - a >= 30);
  if (open) {
    const gx = open[0] + (open[1] - open[0]) * 0.4;
    items.push(
      {
        kind: "thing",
        name: "goat",
        x: gx,
        z: near + SHOULDER + 2.5,
        heading: 40,
      },
      {
        kind: "thing",
        name: "goat",
        x: gx + 1.8,
        z: near + SHOULDER + 3.4,
        heading: 210,
      },
    );
  }
  // One billboard at most, where Kenyan highway boards stand (owner,
  // 2026-12-05: "don't overdo it, realism is of utmost importance"): in
  // the open stretch on the approach to the first trading centre, 30 to
  // 50 m before its first duka, when that stretch is long enough.
  const first = [...towns].sort((p, q) => p[0] - q[0])[0];
  const approach = first
    ? gaps.find(([a, b]) => b <= first[0] && b - a >= 45)
    : undefined;
  if (approach) {
    items.push({
      kind: "billboard",
      x: approach[1] - 30 - noise(seed * 61) * 20,
      brand: "school",
    });
  }
  items.push({ kind: "power", x0: from, x1: to });
  return items;
}

/** A still track for a standing thing, in the scene's units. */
const still = (x: number, z: number, r: number, metre: number): Track => [
  { t: 0, x: x * metre, y: z * metre, r },
  { t: 1, x: x * metre, y: z * metre, r },
];

/** Draws `kenyanRoadside`'s items (metres) in the scene. */
export function Roadside({
  road,
  items,
  tier,
  clock,
  night = false,
  signs,
}: {
  road: LabRoad;
  items: readonly RoadsideItem[];
  tier: BoardTier;
  clock: Clock;
  /** Dark: a billboard's face is lit by its own floodlights. */
  night?: boolean;
  /** Chart signs on the verge (`chart-sign.tsx`), tap to hear. */
  signs?: readonly RoadSignSpot[];
}) {
  const metre = React.useContext(SceneMetre);
  const { far, near } = roadEdges(road);
  const flat = React.useCallback(() => 0, []);
  // Where the visit's ad can go: a duka's board, when the road has one,
  // and its first billboard, when it has one.
  const adPlaces = React.useMemo(
    () =>
      placesForBuildings(
        items.flatMap((item) =>
          item.kind === "building" ? [item.building] : [],
        ),
        items.some((item) => item.kind === "billboard"),
      ),
    [items],
  );
  const ad = useBillboardAd(adPlaces);
  return (
    <LessonAdPlaces value={adPlaces}>
      <group>
        {items.map((item, i) => {
          switch (item.kind) {
            case "building": {
              const d = item.building === "house" ? 5 : 6;
              return (
                <Building
                  key={i}
                  kind={item.building}
                  seed={item.seed}
                  position={[
                    item.x,
                    0,
                    item.near
                      ? near + SET_BACK + d / 2
                      : far - SET_BACK - d / 2,
                  ]}
                  rotation={item.near ? Math.PI : 0}
                  tier={tier}
                />
              );
            }
            case "lamp":
              return (
                <StreetLight
                  key={i}
                  position={[item.x, 0, far - SHOULDER + 0.6]}
                  tier={tier}
                />
              );
            case "acacias":
              return (
                <Acacias
                  key={i}
                  x0={item.x0}
                  x1={item.x1}
                  z0={far - SHOULDER - 6}
                  z1={far - SHOULDER - 30}
                  count={Math.max(1, Math.round((item.x1 - item.x0) / 11))}
                  seed={item.seed}
                />
              );
            case "acacias-near":
              return (
                <Acacias
                  key={i}
                  x0={item.x0}
                  x1={item.x1}
                  z0={near + SHOULDER + 22}
                  z1={near + SHOULDER + 50}
                  count={Math.max(1, Math.round((item.x1 - item.x0) / 16))}
                  seed={item.seed}
                />
              );
            case "power":
              return (
                <PowerLine
                  key={i}
                  x0={item.x0}
                  x1={item.x1}
                  z={far - SHOULDER - 1.4}
                  every={40}
                />
              );
            case "prop":
              return (
                <Prop
                  key={i}
                  spec={PROPS[item.name]}
                  x={item.x}
                  z={item.z}
                  heading={item.heading ?? 90 + ((i * 47) % 360)}
                  tier={tier}
                />
              );
            case "person":
              return (
                <StandingView
                  key={i}
                  thing={{
                    name: item.name,
                    x: item.x * metre,
                    y: item.z * metre,
                    heading: item.heading,
                  }}
                  tier={tier}
                  clock={clock}
                  ground={flat}
                />
              );
            case "boda":
              return (
                <Boda
                  key={i}
                  track={still(item.x, item.z, item.heading, metre)}
                  clock={clock}
                  tier={tier}
                />
              );
            case "thing":
              return (
                <StandingView
                  key={i}
                  thing={{
                    name: item.name,
                    x: item.x * metre,
                    y: item.z * metre,
                    heading: item.heading,
                  }}
                  tier={tier}
                  clock={clock}
                  ground={flat}
                />
              );
            case "billboard":
              return (
                <BrandBillboard
                  key={i}
                  x={item.x}
                  // In the road reserve, just past the shoulder and the
                  // power line, a highway board's full height.
                  z={far - SHOULDER - 3.5}
                  turn={FACES_TRAFFIC}
                  scale={0.75}
                  brand={item.brand}
                  ad={item.brand === "school" ? ad : null}
                  lit={night}
                  tier={tier}
                />
              );
          }
        })}
        {signs?.length ? (
          <RoadSigns spots={signs} far={far} near={near} tier={tier} />
        ) : null}
      </group>
    </LessonAdPlaces>
  );
}

/**
 * A strip painted on the road (the thinking or braking distance): from
 * `from` to `to` (m along x), as far as `reach` says at the clock's moment
 * (the car's front, so it keeps time with the drive).
 */
export function RoadStrip({
  clock,
  from,
  to,
  reach,
  z,
  width,
  colour,
  opacity = 1,
  outline = false,
}: {
  clock: Clock;
  from: number;
  to: number;
  reach?: (t: number) => number;
  z: number;
  width: number;
  colour: string;
  opacity?: number;
  /** A white rim, as the lab's bars had. */
  outline?: boolean;
}) {
  const strip = React.useRef<THREE.Mesh>(null);
  const rim = React.useRef<THREE.Mesh>(null);
  const material = React.useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: colour,
      emissive: colour,
      emissiveIntensity: 0.22,
      roughness: 0.75,
    });
    if (opacity < 1) {
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = false;
    }
    return m;
  }, [colour, opacity]);
  useFrame(() => {
    const end = Math.min(to, Math.max(from, reach ? reach(clock.now()) : to));
    const length = end - from;
    for (const [mesh, extra] of [
      [strip.current, 0],
      [rim.current, 0.12],
    ] as const) {
      if (!mesh) continue;
      mesh.visible = length > 0.02;
      mesh.scale.x = Math.max(0.001, length + (length > 0.02 ? extra : 0));
      mesh.position.x = from + length / 2;
    }
  });
  return (
    <group position={[0, 0, z]}>
      {outline ? (
        <mesh ref={rim} rotation-x={-Math.PI / 2} position-y={0.028}>
          <planeGeometry args={[1, width + 0.14]} />
          <meshStandardMaterial color="#f4f4f0" roughness={0.7} />
        </mesh>
      ) : null}
      <mesh
        ref={strip}
        rotation-x={-Math.PI / 2}
        position-y={0.034}
        material={material}
        renderOrder={opacity < 1 ? 3 : 0}
      >
        <planeGeometry args={[1, width]} />
      </mesh>
    </group>
  );
}

/** A label's picture: bold words on a dark rounded tag (or a red "!" disc). */
function tagTexture(text: string, kind: "tag" | "alert") {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font =
    '700 52px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.font = font;
  const w = kind === "alert" ? 96 : Math.ceil(ctx.measureText(text).width) + 40;
  const h = kind === "alert" ? 96 : 76;
  canvas.width = w;
  canvas.height = h;
  ctx.font = font;
  if (kind === "alert") {
    ctx.fillStyle = "#e5484d";
    ctx.beginPath();
    ctx.arc(48, 48, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  } else {
    ctx.fillStyle = "rgba(14, 16, 20, 0.78)";
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 18);
    ctx.fill();
  }
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + 3);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: w / h };
}

/**
 * Words standing over a spot (m), always facing you and never hidden; a
 * red "!" with `alert`. `follow` moves it with something (scene units
 * per metre handled by the caller); `from` holds it back till then (s).
 */
export function Words({
  text,
  x,
  z,
  y = 1.4,
  size = 0.9,
  alert = false,
  clock,
  from,
  follow,
  opacity = 1,
}: {
  text: string;
  x: number;
  z: number;
  y?: number;
  /** Height of the tag (m). */
  size?: number;
  alert?: boolean;
  clock?: Clock;
  from?: number;
  /** Where it is at a moment (m), instead of `x` and `z`. */
  follow?: (t: number) => { x: number; z: number };
  opacity?: number;
}) {
  const ref = React.useRef<THREE.Sprite>(null);
  const made = React.useMemo(() => {
    const { texture, aspect } = tagTexture(text, alert ? "alert" : "tag");
    const material = new THREE.SpriteMaterial({
      map: texture,
      depthTest: false,
      transparent: true,
      opacity,
    });
    return { material, aspect };
  }, [text, alert, opacity]);
  React.useEffect(
    () => () => {
      made.material.map?.dispose();
      made.material.dispose();
    },
    [made],
  );
  useFrame(() => {
    const s = ref.current;
    if (!s) return;
    const t = clock?.now() ?? 0;
    s.visible = from === undefined || t >= from;
    const at = follow ? follow(t) : { x, z };
    s.position.set(at.x, y, at.z);
  });
  return (
    <sprite
      ref={ref}
      material={made.material}
      position={[x, y, z]}
      scale={[size * made.aspect, size, 1]}
      renderOrder={10}
    />
  );
}

/** A wooden crate's sides: planks, drawn once. */
let crateMap: THREE.Texture | null = null;
function crateTexture() {
  if (crateMap) return crateMap;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#c98a3c";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "#a86e2a";
  for (const y of [20, 42]) ctx.fillRect(0, y, 64, 2);
  ctx.strokeStyle = "#6e4518";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 58, 58);
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.lineTo(58, 58);
  ctx.stroke();
  crateMap = new THREE.CanvasTexture(c);
  crateMap.colorSpace = THREE.SRGBColorSpace;
  return crateMap;
}

/**
 * The crate off the back of the lorry, played from its track: it drops
 * from the lorry's bed in the run's first moments, then stands (or is
 * shoved along, as the physics says).
 */
export function Crate({
  track,
  clock,
  shown,
  size = 0.8,
}: {
  track: Track;
  clock: Clock;
  shown: boolean;
  size?: number;
}) {
  const ref = React.useRef<THREE.Mesh>(null);
  const metre = React.useContext(SceneMetre);
  const scratch = React.useRef(emptyPose());
  const material = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({ map: crateTexture(), roughness: 0.85 }),
    [],
  );
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const t = clock.now();
    const p = poseAt(track, undefined, t, scratch.current, metre);
    m.visible = shown;
    // Off the lorry's bed (1.3 m) and down, with a bounce.
    const fall = 0.4;
    const k = Math.min(1, t / fall);
    const drop = t < fall ? 1.3 * (1 - k * k) : 0;
    const bounce =
      t >= fall && t < fall + 0.25
        ? Math.sin(((t - fall) / 0.25) * Math.PI) * 0.12
        : 0;
    m.position.set(p.x, size / 2 + drop + bounce, p.z);
    m.rotation.set(t < fall ? (1 - k) * 0.6 : 0, -p.heading, 0);
  });
  return (
    <mesh ref={ref} material={material} castShadow receiveShadow>
      <boxGeometry args={[size, size, size]} />
    </mesh>
  );
}

/**
 * The roadside post the count starts from: a white concrete post on your
 * side's shoulder with an amber plate on top, and a dashed amber line
 * across the road so you can see when each vehicle passes it. `lit` makes
 * the plate glow (the moment to start counting).
 */
export function CountPost({
  road,
  x,
  lit,
}: {
  road: LabRoad;
  x: number;
  lit: boolean;
}) {
  const { far, near } = roadEdges(road);
  const plate = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffb224",
        emissive: "#ff9900",
        roughness: 0.4,
      }),
    [],
  );
  plate.emissiveIntensity = lit ? 1.4 : 0.15;
  const dashes = React.useMemo(() => {
    const out: number[] = [];
    for (let z = far + 0.3; z < near - 0.3; z += 1.1) out.push(z + 0.35);
    return out;
  }, [far, near]);
  return (
    <group position={[x, 0, 0]}>
      {dashes.map((z) => (
        <mesh key={z} rotation-x={-Math.PI / 2} position={[0, 0.03, z]}>
          <planeGeometry args={[0.22, 0.7]} />
          <meshStandardMaterial
            color="#ffb224"
            emissive="#ff9900"
            emissiveIntensity={0.35}
            roughness={0.6}
          />
        </mesh>
      ))}
      <group position={[0, 0, near + 1.1]}>
        <mesh position-y={0.7} castShadow>
          <boxGeometry args={[0.2, 1.4, 0.2]} />
          <meshStandardMaterial color="#efefe9" roughness={0.8} />
        </mesh>
        <mesh position-y={1.05} castShadow>
          <boxGeometry args={[0.22, 0.16, 0.22]} />
          <meshStandardMaterial color="#1d1f22" roughness={0.6} />
        </mesh>
        <mesh position-y={1.75} material={plate} castShadow>
          <boxGeometry args={[0.9, 0.62, 0.08]} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * The scene's camera, riding along: framed for `shot` (as `SceneCamera`
 * frames it), then moved along the road by `along` metres at each moment.
 */
export function RideAlong({
  shot,
  clock,
  along,
}: {
  shot: Shot;
  clock: Clock;
  along: (t: number) => number;
}) {
  const { camera, size, invalidate } = useThree();
  const base = React.useRef(new THREE.Vector3());
  const turn = React.useRef(new THREE.Quaternion());
  React.useLayoutEffect(() => {
    if (!isPerspective(camera)) return;
    frame(camera, shot, size.width / Math.max(1, size.height));
    base.current.copy(camera.position);
    turn.current.copy(camera.quaternion);
    invalidate();
  }, [camera, shot, size.width, size.height, invalidate]);
  // The whole pose every frame (where and which way), so a camera move of
  // the stage's director (`director.tsx`) never stays behind in it.
  useFrame(() => {
    const b = base.current;
    camera.position.set(b.x + along(clock.now()), b.y, b.z);
    camera.quaternion.copy(turn.current);
  }, -1);
  return null;
}

/**
 * The sun's shadows and the haze, fitted to the shot: the stage's sun
 * casts shadows over 90 m about the origin and its haze starts 70 m out,
 * both made for a street; a long road needs both stretched and centred
 * on what is in view (and moved along with a camera that rides along).
 */
export function ShotLight({
  box,
  clock,
  along,
}: {
  box: Shot["box"];
  clock?: Clock;
  along?: (t: number) => number;
}) {
  const scene = useThree((s) => s.scene);
  const sun = React.useRef<THREE.DirectionalLight | null>(null);
  const half = Math.max(
    45,
    Math.hypot(box.x1 - box.x0, box.z1 - box.z0) / 2 + 10,
  );
  const cx = (box.x0 + box.x1) / 2;
  const cz = (box.z0 + box.z1) / 2;
  React.useEffect(() => {
    let light: THREE.DirectionalLight | null = null;
    scene.traverse((n) => {
      if (!light && (n as THREE.DirectionalLight).isDirectionalLight) {
        light = n as THREE.DirectionalLight;
      }
    });
    const fog = scene.fog instanceof THREE.Fog ? scene.fog : null;
    const fogWas = fog ? { near: fog.near, far: fog.far } : null;
    const span = box.x1 - box.x0;
    if (fog) {
      fog.near += span * 0.9;
      fog.far += span * 1.6;
    }
    if (!light) {
      return () => {
        if (fog && fogWas) Object.assign(fog, fogWas);
      };
    }
    const l = light as THREE.DirectionalLight;
    sun.current = l;
    const was = {
      position: l.position.clone(),
      target: l.target.position.clone(),
      cam: { ...l.shadow.camera },
    };
    const cam = l.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = 1;
    cam.far = half * 3 + 60;
    cam.updateProjectionMatrix();
    return () => {
      l.position.copy(was.position);
      l.target.position.copy(was.target);
      l.target.updateMatrixWorld();
      cam.left = was.cam.left;
      cam.right = was.cam.right;
      cam.top = was.cam.top;
      cam.bottom = was.cam.bottom;
      cam.near = was.cam.near;
      cam.far = was.cam.far;
      cam.updateProjectionMatrix();
      if (fog && fogWas) Object.assign(fog, fogWas);
      sun.current = null;
    };
  }, [scene, half, box.x0, box.x1]);
  const dir = React.useMemo(
    () => new THREE.Vector3(-30, 45, -25).normalize(),
    [],
  );
  useFrame(() => {
    const l = sun.current;
    if (!l) return;
    const x = cx + (along && clock ? along(clock.now()) : 0);
    l.target.position.set(x, 0, cz);
    l.target.updateMatrixWorld();
    l.position.set(x, 0, cz).addScaledVector(dir, half + 50);
  });
  return null;
}

/**
 * Waits for a scene's clock to reach a moment, then runs `then` (after
 * `afterMs`): a verdict lands once the drive has been seen. It polls the
 * clock from the commit after `key` changes, so a new run's clock is
 * read, not the last one's. If the scene is not drawn (`ready` false),
 * the wall clock stands in, so a lab never waits forever.
 */
export function useClockWait(
  now: React.RefObject<(() => number) | null>,
  ready: React.RefObject<boolean>,
  key: string | number,
) {
  const pending = React.useRef<{
    at: number;
    afterMs: number;
    then: () => void;
  } | null>(null);
  const [asked, setAsked] = React.useState(0);
  React.useEffect(() => {
    const p = pending.current;
    if (!p) return;
    let frameId = 0;
    let timer = 0;
    const started = performance.now();
    const tick = () => {
      if (pending.current !== p) return;
      const t = ready.current
        ? (now.current?.() ?? 0)
        : (performance.now() - started) / 1000;
      if (t >= p.at - 0.001) {
        timer = window.setTimeout(() => {
          if (pending.current !== p) return;
          pending.current = null;
          p.then();
        }, p.afterMs);
        return;
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(timer);
    };
  }, [key, asked, now, ready]);
  React.useEffect(
    () => () => {
      pending.current = null;
    },
    [],
  );
  return React.useCallback((at: number, then: () => void, afterMs = 0) => {
    pending.current = { at, afterMs, then };
    setAsked((n) => n + 1);
  }, []);
}
