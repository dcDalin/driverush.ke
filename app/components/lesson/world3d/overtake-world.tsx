/**
 * The overtaking scene's world in 3D (`custom/overtake-scene.tsx`, lesson
 * 1.4): a two-way country road through a small Kenyan trading centre, in
 * the scene's own units (`METRE`), its yellow centre line as the scene
 * says, and a camera that rides with the lorry.
 *
 * The 2D picture rode with the lorry: the road scrolled under still
 * traffic at `ROAD_SPEED`. Here the road stands and everything drives:
 * world x is the picture's x plus `ROAD_SPEED` times the clock's moment,
 * and the camera moves by the same, so what is on screen, and where, is
 * what the picture showed (and what is judged). A loop's road repeats
 * every strip, so the camera's jump back at the loop's end does not show.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import type * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import { BROKEN, ROAD_SPEED } from "~/lib/lesson/overtake";
import { METRE } from "~/lib/lesson/sim/drive";

import type { Clock } from "./actors";
import { FACES_TRAFFIC, SceneBillboard } from "./brand-billboard";
import { frame, isPerspective, type Shot } from "./camera";
import type { CastMember, StandingThing } from "./cast";
import { FlatGround, type GroundSpec, slabHeightAt } from "./flat-ground";
import { type LaneLine, LaneLines } from "./lane-lines";
import { SunContext } from "./scene-light";

/** The road across the picture (units): its edges and middle. */
export const ROAD = { top: 35, bottom: 125, middle: 80 } as const;
/** The picture's depth (units), from the far verge to the near. */
export const H = 150;

/** How far the road runs (units) behind and ahead of the camera's travel. */
const RUN = { from: -1600, to: 4200 } as const;

const SURFACES: GroundSpec = {
  metre: METRE,
  // The grass beyond runs out round the middle of the camera's travel.
  width: 1600,
  height: H,
  surfaces: [
    // Red murram shoulders either side of the tar.
    {
      kind: "earth",
      x: RUN.from,
      y: ROAD.top - 14,
      w: RUN.to - RUN.from,
      h: 14,
    },
    {
      kind: "earth",
      x: RUN.from,
      y: ROAD.bottom,
      w: RUN.to - RUN.from,
      h: 12,
    },
    {
      kind: "tar",
      x: RUN.from,
      y: ROAD.top,
      w: RUN.to - RUN.from,
      h: ROAD.bottom - ROAD.top,
    },
  ],
};

const m = (units: number) => units / METRE;
/** The 2D picture's broken line: 14 painted, 10 gap (units). */
const DASH = [m(14), m(10)] as const;
const CENTRE = { colour: "yellow", width: 0.2 } as const;

const EDGES: readonly LaneLine[] = [ROAD.top + 4, ROAD.bottom - 4].map((y) => ({
  from: { x: RUN.from, y },
  to: { x: RUN.to, y },
  width: 0.16,
}));

/** The question's road: one line all along, broken or continuous. */
export function chooseGround(broken: boolean) {
  const lines: LaneLine[] = [
    ...EDGES,
    {
      ...CENTRE,
      from: { x: RUN.from, y: ROAD.middle },
      to: { x: RUN.to, y: ROAD.middle },
      dash: broken ? DASH : undefined,
    },
  ];
  return groundOf(lines);
}

/**
 * The pass task's road: its line strip (`LINE_STRIP`) over and over,
 * broken where `BROKEN` says, with the arrows that bend back to your side
 * before each broken stretch ends.
 */
export function passGround(strip: number) {
  const lines: LaneLine[] = [...EDGES];
  const cuts = [0, ...BROKEN.flatMap((b) => [b.from, b.to]), strip];
  for (let k = Math.floor(RUN.from / strip); k * strip < RUN.to; k += 1) {
    const offset = k * strip;
    cuts.slice(0, -1).forEach((from, i) => {
      const to = cuts[i + 1] ?? strip;
      if (to <= from) return;
      lines.push({
        ...CENTRE,
        from: { x: offset + from, y: ROAD.middle },
        to: { x: offset + to, y: ROAD.middle },
        dash: i % 2 === 1 ? DASH : undefined,
      });
    });
    for (const b of BROKEN) {
      for (const back of [150, 100, 50]) {
        const x = offset + b.to - back;
        const tip = { x: x + 22, y: ROAD.middle - 16 };
        const arrow = { width: 0.24 };
        lines.push(
          { ...arrow, from: { x, y: ROAD.middle - 4 }, to: tip },
          { ...arrow, from: tip, to: { x: tip.x - 8, y: tip.y } },
          { ...arrow, from: tip, to: { x: tip.x - 3, y: tip.y + 7 } },
        );
      }
    }
  }
  return groundOf(lines);
}

function groundOf(lines: readonly LaneLine[]) {
  return {
    draw: (
      <>
        <FlatGround spec={SURFACES} />
        <LaneLines lines={lines} metre={METRE} />
      </>
    ),
    at: (x: number, z: number) => slabHeightAt(SURFACES, x, z),
  };
}

/**
 * One stretch of the roadside, `period` units long, from `x`: a small
 * trading centre on the far side (dukas with mabati roofs, a streetlight,
 * people waiting) and trees between, low bushes on the near side so the
 * road shows over them.
 */
function stretch(x: number, period: number): StandingThing[] {
  if (period < 600) {
    return [
      { name: "tree-large", x: x + 20, y: 12 },
      { name: "shop", x: x + 82, y: -20 },
      { name: "man-stand", x: x + 128, y: 24, heading: 100 },
      { name: "lamp", x: x + 150, y: 27 },
      { name: "tree-round", x: x + 196, y: 14 },
      { name: "bush", x: x + 246, y: 18 },
      { name: "tree-small", x: x + 284, y: 10 },
      { name: "bush", x: x + 68, y: 140 },
      { name: "bush", x: x + 146, y: 146 },
      { name: "bush", x: x + 224, y: 140 },
      { name: "bush", x: x + 302, y: 146 },
    ];
  }
  const out: StandingThing[] = [
    { name: "shop", x: x + 440, y: -20 },
    { name: "shop", x: x + 530, y: -20 },
    { name: "house-a", x: x + 626, y: -16 },
    { name: "lamp", x: x + 486, y: 27 },
    { name: "man-stand", x: x + 470, y: 24, heading: 110 },
    { name: "woman-stand", x: x + 506, y: 26, heading: 80 },
    { name: "woman2-stand", x: x + 590, y: 23, heading: 120 },
    // The trading centre's own life (`verge-life.tsx`): a water tank behind
    // the first duka, hens in front of the second, a rusted fence round the
    // house's plot, a donkey tethered past it, goats on the near verge.
    { name: "water-tank", x: x + 455, y: -70 },
    { name: "chicken", x: x + 517, y: 12, heading: 40 },
    { name: "chicken", x: x + 525, y: 15, heading: 170 },
    { name: "mabati-rust", x: x + 626, y: -62, heading: 90 },
    { name: "donkey", x: x + 690, y: 6, heading: 80 },
    { name: "goat", x: x + 262, y: 158, heading: 60 },
    { name: "goat", x: x + 278, y: 164, heading: 230 },
  ];
  const trees = ["tree-large", "bush", "tree-round", "tree-small"] as const;
  for (let i = 0, at = 40; at < period; i += 1, at += 75) {
    if (at < 400 || at > 680) {
      out.push({
        name: trees[i % trees.length]!,
        x: x + at,
        y: i % 2 ? 10 : 18,
      });
    }
    out.push({ name: "bush", x: x + at + 38, y: i % 2 ? 146 : 140 });
  }
  return out;
}

/** The roadside over `from` to `to` (units), repeating every `period`. */
export function roadside(
  period: number,
  from: number,
  to: number,
): StandingThing[] {
  const out: StandingThing[] = [];
  for (let k = Math.floor(from / period); k * period < to; k += 1) {
    out.push(...stretch(k * period, period));
  }
  return out;
}

/**
 * The billboards along a looping road (owner, 2026-12-05: "subtly push the
 * brand"): one every `every` units, at the same spot (`at`) each time, so
 * the loop has no seam. `every` must be a whole number of the roadside's
 * strips and divide the loop's own distance: the overtaking road's strip
 * (1200), the keep-left film's loop (three of its 312 strips). In the road
 * reserve between two trees, facing the traffic coming along your lane
 * (`FACES_TRAFFIC`). Never one a short strip: every 31 m would shout.
 */
export function RoadsideBillboards({
  every,
  at,
  from,
  to,
  tier,
}: {
  every: number;
  at: number;
  from: number;
  to: number;
  tier: BoardTier;
}) {
  const spots: number[] = [];
  for (let k = Math.floor(from / every); k * every < to; k += 1) {
    spots.push(k * every + at);
  }
  return (
    <>
      {spots.map((x) => (
        <SceneBillboard
          key={x}
          x={x / METRE}
          z={-42 / METRE}
          turn={FACES_TRAFFIC}
          scale={0.7}
          tier={tier}
        />
      ))}
    </>
  );
}

/** Boda bodas parked at the trading centres, their riders waiting for fares. */
export function bodaStage(
  period: number,
  from: number,
  to: number,
): CastMember[] {
  const at = period < 600 ? 104 : 560;
  const out: CastMember[] = [];
  for (let k = Math.floor(from / period); k * period < to; k += 1) {
    const x = k * period + at;
    out.push({
      id: `boda-stage-${k}`,
      look: { boda: true },
      kind: "boda",
      track: [
        { t: 0, x, y: 26, r: 25 },
        { t: 1, x, y: 26, r: 25 },
      ],
    });
  }
  return out;
}

/**
 * Frames the picture as `SceneCamera` does, then rides along the road
 * with the clock (`ROAD_SPEED`), the sun's shadows with it.
 */
export function FollowCamera({ shot, clock }: { shot: Shot; clock: Clock }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  // The canvas's own sun (`world-canvas.tsx`), to take its shadows along.
  const sunLight = React.useContext(SunContext);
  const base = React.useRef<{
    at: THREE.Vector3;
    turn: THREE.Quaternion;
    aspect: number;
    shot: Shot;
  } | null>(null);
  const sun = React.useRef<{
    light: THREE.DirectionalLight;
    x: number;
    tx: number;
  } | null>(null);
  useFrame(() => {
    if (!isPerspective(camera)) return;
    const aspect = size.width / Math.max(1, size.height);
    const b = base.current;
    if (!b || b.aspect !== aspect || b.shot !== shot) {
      frame(camera, shot, aspect);
      base.current = {
        at: camera.position.clone(),
        turn: camera.quaternion.clone(),
        aspect,
        shot,
      };
    }
    // The whole pose every frame (where and which way), so a camera move
    // of the stage's director (`director.tsx`) never stays behind in it.
    const shift = m(ROAD_SPEED * clock.now());
    camera.position.copy(base.current!.at);
    camera.position.x += shift;
    camera.quaternion.copy(base.current!.turn);
    const light = sunLight?.current;
    if (!sun.current && light) {
      sun.current = {
        light,
        x: light.position.x,
        tx: light.target.position.x,
      };
    }
    const s = sun.current;
    if (s) {
      s.light.position.x = s.x + shift;
      s.light.target.position.x = s.tx + shift;
      s.light.target.updateMatrixWorld();
    }
  }, -1);
  return null;
}
