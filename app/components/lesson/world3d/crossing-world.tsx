/**
 * The crossing scene in 3D (lesson 1.5): a two-way road with a zebra
 * crossing, on the shared stage (`SceneStage`). Laid out on the flat the
 * physics uses (`crossing-physics.ts`, 400 by 170 units at `METRE`): the
 * road from y 40 to 130 (centre line 85), your lane the far one (Kenya
 * keeps left, you head right), the stripes from x 232 to 272 and your stop
 * line at x 224.
 *
 * A Kenyan street: dukas and a block behind the far pavement on red
 * murram, streetlights, people waiting, a boda boda parked on the verge,
 * a yellow centre line and white edge and stop lines.
 */
import * as React from "react";

import { CROSSING, CROSSING_WAITING } from "~/lib/lesson/crossing-physics";
import { METRE } from "~/lib/lesson/sim/drive";
import type { LiveRun } from "~/lib/lesson/sim/live-run";

import { FACES_TRAFFIC, SceneBillboard } from "./brand-billboard";
import type { Shot } from "./camera";
import type { CastMember, StandingThing } from "./cast";
import type { Paint } from "./flat-ground";
import { groundIn } from "./junction-world";
import { Acacias, PowerLine } from "./roadside";
import { SceneStage } from "./scene-stage";

const ROAD = { top: 40, bottom: 130, middle: 85 } as const;
/** The crossing and your stop line: the physics' own numbers. */
const ZEBRA = CROSSING.zebra;
const LINE = CROSSING.line;
const FAR_LEFT = -700;
const FAR_RIGHT = 1600;
const LONG = FAR_RIGHT - FAR_LEFT;
/** The painted layer: the road as far as it can be seen. */
const PAINTED = { x: -150, y: 30, w: 800, h: 110 } as const;

const PAINT: Paint[] = (() => {
  const pl = PAINTED.x;
  const pr = PAINTED.x + PAINTED.w;
  const after = ZEBRA.x + ZEBRA.width;
  const yellow = { colour: "yellow", width: 0.15, dash: [1.41, 1.01] } as const;
  return [
    // The centre line, broken, stopping short of the crossing both sides.
    {
      kind: "line",
      points: [
        { x: pl, y: ROAD.middle },
        { x: LINE - 6, y: ROAD.middle },
      ],
      ...yellow,
    },
    {
      kind: "line",
      points: [
        { x: after + 14, y: ROAD.middle },
        { x: pr, y: ROAD.middle },
      ],
      ...yellow,
    },
    // Edge lines, a hand's width in from the kerbs; open at the crossing.
    ...[ROAD.top + 2.5, ROAD.bottom - 2.5].flatMap((y): Paint[] => [
      {
        kind: "line",
        points: [
          { x: pl, y },
          { x: LINE - 4, y },
        ],
        width: 0.12,
      },
      {
        kind: "line",
        points: [
          { x: after + 12, y },
          { x: pr, y },
        ],
        width: 0.12,
      },
    ]),
    {
      kind: "zebra",
      rect: {
        x: ZEBRA.x,
        y: ROAD.top,
        w: ZEBRA.width,
        h: ROAD.bottom - ROAD.top,
      },
      across: "y",
    },
    // The stop lines, one each way, before the stripes.
    {
      kind: "line",
      points: [
        { x: LINE, y: ROAD.top + 3 },
        { x: LINE, y: ROAD.middle - 3 },
      ],
      width: 0.3,
    },
    {
      kind: "line",
      points: [
        { x: after + 8, y: ROAD.middle + 3 },
        { x: after + 8, y: ROAD.bottom - 3 },
      ],
      width: 0.3,
    },
  ];
})();

const GROUND = groundIn(
  {
    metre: METRE,
    surfaces: [
      // Red murram beyond both pavements, in front of the dukas.
      { kind: "earth", x: FAR_LEFT, y: 2, w: LONG, h: 24 },
      { kind: "earth", x: FAR_LEFT, y: 144, w: LONG, h: 24 },
      { kind: "tar", x: FAR_LEFT, y: ROAD.top, w: LONG, h: 90 },
    ],
    // Raised pavements, a kerb high.
    slabs: [
      { x: FAR_LEFT, y: ROAD.top - 14, w: LONG, h: 14 },
      { x: FAR_LEFT, y: ROAD.bottom, w: LONG, h: 14 },
    ],
    paint: PAINT,
  },
  PAINTED,
);

/** A far-side building's middle (units): its front 2 m behind the pavement. */
const BUILDING_Y = ROAD.top - 14 - (2 + 3) * METRE;

const STANDING: readonly StandingThing[] = [
  // The far side: dukas, a block, trees between, a streetlight.
  { name: "shop", x: 40, y: BUILDING_Y, heading: 90 },
  { name: "block-a", x: 135, y: BUILDING_Y, heading: 90 },
  { name: "tree-large", x: 205, y: BUILDING_Y - 20 },
  { name: "shop", x: 330, y: BUILDING_Y + 1, heading: 90 },
  { name: "house-a", x: 420, y: BUILDING_Y, heading: 90 },
  { name: "tree-round", x: -60, y: BUILDING_Y - 20 },
  { name: "lamp", x: 196, y: 32, heading: 90 },
  { name: "woman-stand", x: 300, y: 31, heading: 90 },
  { name: "man-stand", x: 350, y: 14, heading: 110 },
  // Your side: low things only, so nothing stands between you and the road.
  { name: "lamp", x: 170, y: 138, heading: 270 },
  { name: "man-stand", x: 330, y: 137, heading: 180 },
  { name: "bush", x: 70, y: 156 },
  { name: "bush", x: 120, y: 160 },
  { name: "bush", x: 384, y: 158 },
  // The roadside's life (`verge-life.tsx`): a water tank behind the block,
  // goats on your verge, clear of the crossing and the boda stage.
  { name: "water-tank", x: 157, y: BUILDING_Y - 50 },
  { name: "goat", x: 190, y: 172, heading: 60 },
  { name: "goat", x: 203, y: 178, heading: 240 },
];

/** A boda boda parked on the verge, its rider waiting for a fare. */
const PARKED_BODA: CastMember = {
  id: "boda-stage",
  look: { boda: true },
  kind: "boda",
  track: [
    { t: 0, x: 24, y: 156, r: 10 },
    { t: 1, x: 24, y: 156, r: 10 },
  ],
};

/** Framed on the car's start and the crossing, the far pavement's people in view. */
const SHOT: Shot = {
  box: { x0: 30 / METRE, x1: 350 / METRE, z0: 0, z1: 150 / METRE },
  tall: 2.2,
  yaw: -22,
  pitch: 36,
  trim: 0.12,
};

export function CrossingStage({
  label,
  run,
  playKey,
  finished,
  flagSlot,
}: {
  label: string;
  /** The answer's run, played live; null: the picture before an answer. */
  run: LiveRun | null;
  playKey: string;
  finished: boolean;
  flagSlot: (flag: { text: string; delay: number }) => React.ReactNode;
}) {
  const shown = run ?? CROSSING_WAITING;
  const cast = React.useMemo<CastMember[]>(
    () => [
      {
        id: "you",
        look: { vehicle: "you" },
        kind: "car",
        track: shown.tracks.you!,
        pose: run?.poses.you,
      },
      {
        id: "walker",
        look: { person: "child" },
        kind: "walker",
        track: shown.tracks.child!,
      },
      PARKED_BODA,
    ],
    [shown, run],
  );
  return (
    <SceneStage
      label={label}
      shot={SHOT}
      ground={GROUND}
      cast={cast}
      standing={STANDING}
      // The child is the one to watch: a marker over her head.
      marked={MARKED}
      run={run}
      playback={{ key: playKey, duration: shown.seconds, finished }}
      flagSlot={flagSlot}
      extras={(_clock, tier) => (
        <>
          {/* Power poles along the far pavement, acacias back in the grass. */}
          <PowerLine x0={-30} x1={75} z={(ROAD.top - 14) / METRE + 0.35} />
          <Acacias x0={-45} x1={85} z0={-38} z1={-12} count={10} />
          {/* A billboard on the plot between the first duka and the
              block, well before the crossing (never by it), facing the
              traffic coming along your lane. */}
          <SceneBillboard
            x={88 / METRE}
            z={BUILDING_Y / METRE - 4}
            turn={FACES_TRAFFIC}
            scale={0.42}
            tier={tier}
          />
        </>
      )}
    />
  );
}

const MARKED = ["walker"] as const;
