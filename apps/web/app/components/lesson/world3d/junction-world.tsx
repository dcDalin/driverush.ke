/**
 * The junction scene in 3D (lesson 1.1, and the home page's first
 * question): a side road with a STOP or GIVE WAY sign joining a two-way
 * main road, on the shared stage (`SceneStage`). Laid out on the flat the
 * physics uses (`junction-physics.ts`, 360 by 250 units at `METRE`): the
 * main road runs left to right (y 70 to 150, centre line 110), the side
 * road comes up to it from you (x 130 to 210, its line at y 154).
 *
 * A Kenyan junction: dukas and a block across the road with people at
 * their fronts, red murram verges beside the pavements, a streetlight, a
 * boda boda waiting at the corner, yellow centre lines and white edge and
 * stop lines. The gap task's traffic is its own looped strip
 * (`junction-gap.ts`), drawn here from the same numbers it is judged on.
 */
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import {
  CONVOY,
  CONVOY_Y,
  convoyStepper,
  ENTRY_X,
  type Follower,
  nextSafe,
  PERIOD,
  SPEED,
} from "~/lib/lesson/junction-gap";
import {
  joined,
  junctionPlan,
  type JunctionPlay,
} from "~/lib/lesson/junction-physics";
import { KIND, METRE } from "~/lib/lesson/sim/drive";
import type { Key, Track } from "~/lib/lesson/sim/track";

import { Boda, type Clock, Vehicle } from "./actors";
import { FACES_TRAFFIC, SceneBillboard } from "./brand-billboard";
import type { Shot } from "./camera";
import type { CastMember, GroundAt, StandingThing } from "./cast";
import type { VehicleName } from "./catalog";
import { ChartSign, faceHeight } from "./chart-sign";
import {
  FlatGround,
  type GroundSpec,
  type Paint,
  type Pt,
  type Rect,
  slabHeightAt,
  type Surface,
} from "./flat-ground";
import { Acacias, PowerLine } from "./roadside";
import { type ScenePlayback, SceneStage } from "./scene-stage";
import { useLiveRun } from "./use-run";
import type { SceneClock } from "./use-scene-clock";

export type JunctionSignKind = "stop" | "give-way";

export type JunctionStageProps = {
  sign: JunctionSignKind;
  label: string;
  /**
   * What your car does: played live by the physics (`junction-physics.ts`),
   * the matatu and the boda braking for you as people do; `still` and
   * `wait` stand where everything starts.
   */
  play: JunctionPlay;
  /** Start again whenever this changes (not in the gap task). */
  playKey: string;
  /** The matatu on the main road (not in the gap task). */
  traffic: boolean;
  /** The boda boda hidden behind the matatu. */
  boda: boolean;
  /**
   * The gap task: its looped traffic on the scene's clock (restarted by
   * `run`), and your car's play starting when Go was pressed (`pressedAt`,
   * seconds on that clock).
   */
  gap?: { run: number; pressedAt?: number; joining?: boolean };
  /** Words over the picture: left out, what the run says as it happens. */
  flag?: { text: string; at: number } | null;
  flagSlot?: (flag: { text: string; delay: number }) => React.ReactNode;
  overlay?: (clock: SceneClock, ready: boolean) => React.ReactNode;
  onClock?: (now: () => number) => void;
  onReady?: () => void;
  /** Your car joining from the line is in its lane (shown on the picture). */
  onJoined?: () => void;
};

// ---- a ground as data, anywhere on the flat ----------------------------------

const shiftPt = (p: Pt, ox: number, oy: number): Pt => ({
  x: p.x - ox,
  y: p.y - oy,
});
const shiftRect = <T extends Rect>(r: T, ox: number, oy: number): T => ({
  ...r,
  x: r.x - ox,
  y: r.y - oy,
});

/**
 * A `GroundSpec` whose painted layer covers `box` (scene units) rather
 * than starting at the origin, so lines can run on past the scene's left
 * and top edges: the spec is drawn moved by the box's corner.
 */
export function groundIn(
  spec: Omit<GroundSpec, "width" | "height">,
  box: { x: number; y: number; w: number; h: number },
): { draw: React.ReactNode; at: GroundAt } {
  const { x: ox, y: oy } = box;
  const moved: GroundSpec = {
    metre: spec.metre,
    width: box.w,
    height: box.h,
    surfaces: spec.surfaces.map((s): Surface =>
      "points" in s
        ? { kind: s.kind, points: s.points.map((p) => shiftPt(p, ox, oy)) }
        : shiftRect(s, ox, oy),
    ),
    slabs: spec.slabs?.map((s) => shiftRect(s, ox, oy)),
    paint: spec.paint?.map((p): Paint => {
      if (p.kind === "zebra") return { ...p, rect: shiftRect(p.rect, ox, oy) };
      return { ...p, points: p.points.map((q) => shiftPt(q, ox, oy)) };
    }),
  };
  const m = spec.metre;
  return {
    draw: (
      <group position={[ox / m, 0, oy / m]}>
        <FlatGround spec={moved} />
      </group>
    ),
    at: (x, z) => slabHeightAt(moved, x - ox / m, z - oy / m),
  };
}

// ---- traffic going round and round ----------------------------------------------

const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * A vehicle driving one way along a lane for ever: at `x0` (its middle,
 * units) at 0 s, `speed` units a second (negative: leftward). Wherever it
 * is, it is drawn at the one place in `from` to `from + span` it would be
 * if the traffic repeated every `span` units, so a strip that loops
 * (`junction-gap.ts`) is drawn exactly as it is judged, and the jump back
 * happens out of sight.
 */
export function LoopedVehicle({
  look,
  y,
  x0,
  speed,
  heading,
  from = -300,
  span = 900,
  clock,
  tier,
}: {
  look: VehicleName | "boda";
  y: number;
  x0: number;
  speed: number;
  heading: number;
  from?: number;
  span?: number;
  clock: Clock;
  tier: BoardTier;
}) {
  const period = span / Math.abs(speed);
  const track = React.useMemo<Track>(() => {
    const start = from + mod(x0 - from, span);
    const edge = speed < 0 ? from : from + span;
    const back = speed < 0 ? from + span : from;
    const toEdge = Math.abs(edge - start) / Math.abs(speed);
    const key = (t: number, x: number, o?: number): Key => ({
      t,
      x,
      y,
      r: heading,
      ...(o === undefined ? {} : { o }),
    });
    if (toEdge < 0.002 || toEdge > period - 0.002) {
      return [key(0, back), key(period, edge)];
    }
    // Hidden for the instant it jumps back.
    return [
      key(0, start),
      key(toEdge, edge, 0),
      key(toEdge + 0.001, back),
      key(period, start),
    ];
  }, [x0, y, speed, heading, from, span, period]);
  const looped = React.useMemo<Clock>(
    () => ({ now: () => mod(clock.now(), period) }),
    [clock, period],
  );
  if (look === "boda") return <Boda track={track} clock={looped} tier={tier} />;
  return (
    <Vehicle
      name={look}
      kind={look === "matatu" ? "matatu" : "car"}
      track={track}
      clock={looped}
      tier={tier}
    />
  );
}

// ---- the junction ---------------------------------------------------------------

const MAIN = { top: 70, bottom: 150, middle: 110 } as const;
const SIDE = { left: 130, right: 210, middle: 170 } as const;
/** How far the roads run on past the scene (units), so no end shows. */
const FAR_LEFT = -900;
const FAR_RIGHT = 1300;
const LONG = FAR_RIGHT - FAR_LEFT;
const SIDE_END = 700;
/** The painted layer: the roads as far as they can be seen. */
const PAINTED = { x: -150, y: 50, w: 750, h: 250 } as const;

const WHITE_LINE = 0.12;

function junctionSpec(sign: JunctionSignKind) {
  const pl = PAINTED.x;
  const pr = PAINTED.x + PAINTED.w;
  const pb = PAINTED.y + PAINTED.h;
  const line = (
    points: Pt[],
    rest: Omit<Extract<Paint, { kind: "line" }>, "kind" | "points"> = {},
  ): Paint => ({ kind: "line", points, ...rest });
  const paint: Paint[] = [
    // The main road's centre line: yellow and broken, as on a two-way road.
    line(
      [
        { x: pl, y: MAIN.middle },
        { x: pr, y: MAIN.middle },
      ],
      { colour: "yellow", width: 0.15, dash: [1.41, 1.01] },
    ),
    // Edge lines, a hand's width in from the kerbs; open at the mouth.
    line(
      [
        { x: pl, y: MAIN.top + 2.5 },
        { x: pr, y: MAIN.top + 2.5 },
      ],
      { width: WHITE_LINE },
    ),
    line(
      [
        { x: pl, y: MAIN.bottom - 2.5 },
        { x: SIDE.left - 2.5, y: MAIN.bottom - 2.5 },
      ],
      { width: WHITE_LINE },
    ),
    line(
      [
        { x: SIDE.right + 2.5, y: MAIN.bottom - 2.5 },
        { x: pr, y: MAIN.bottom - 2.5 },
      ],
      { width: WHITE_LINE },
    ),
    line(
      [
        { x: SIDE.left + 2.5, y: 162 },
        { x: SIDE.left + 2.5, y: pb },
      ],
      { width: WHITE_LINE },
    ),
    line(
      [
        { x: SIDE.right - 2.5, y: 162 },
        { x: SIDE.right - 2.5, y: pb },
      ],
      { width: WHITE_LINE },
    ),
    // The side road's centre line.
    line(
      [
        { x: SIDE.middle, y: 168 },
        { x: SIDE.middle, y: pb },
      ],
      { colour: "yellow", width: 0.15, dash: [1.21, 1.01] },
    ),
    // The line you stop or give way at, across your half.
    ...(sign === "stop"
      ? [
          line(
            [
              { x: SIDE.left, y: 154 },
              { x: SIDE.middle, y: 154 },
            ],
            { width: 0.4 },
          ),
        ]
      : [
          line(
            [
              { x: SIDE.left, y: 153 },
              { x: SIDE.middle, y: 153 },
            ],
            { width: 0.24, dash: [0.6, 0.4] },
          ),
          line(
            [
              { x: SIDE.left, y: 158 },
              { x: SIDE.middle, y: 158 },
            ],
            { width: 0.24, dash: [0.6, 0.4] },
          ),
          // The triangle painted on the road before the line.
          line(
            [
              { x: 150, y: 176 },
              { x: 140, y: 196 },
              { x: 160, y: 196 },
              { x: 150, y: 176 },
              { x: 140, y: 196 },
            ],
            { width: 0.22 },
          ),
        ]),
  ];
  return groundIn(
    {
      metre: METRE,
      surfaces: [
        // Red murram: in front of the dukas, and beyond every pavement.
        { kind: "earth", x: FAR_LEFT, y: 18, w: LONG, h: 38 },
        { kind: "earth", x: FAR_LEFT, y: 162, w: 1008, h: 32 },
        { kind: "earth", x: 88, y: 162, w: 30, h: SIDE_END - 162 },
        { kind: "earth", x: 222, y: 162, w: FAR_RIGHT - 222, h: 32 },
        { kind: "earth", x: 222, y: 162, w: 30, h: SIDE_END - 162 },
        // The roads.
        { kind: "tar", x: FAR_LEFT, y: MAIN.top, w: LONG, h: 80 },
        { kind: "tar", x: SIDE.left, y: MAIN.bottom, w: 80, h: SIDE_END },
      ],
      // Pavements, a kerb high.
      slabs: [
        { x: FAR_LEFT, y: 56, w: LONG, h: 14 },
        { x: FAR_LEFT, y: 150, w: 118 - FAR_LEFT, h: 12 },
        { x: 118, y: 150, w: 12, h: SIDE_END - 150 },
        { x: SIDE.right, y: 150, w: 12, h: SIDE_END - 150 },
        { x: 222, y: 150, w: FAR_RIGHT - 222, h: 12 },
      ],
      paint,
    },
    PAINTED,
  );
}

const GROUNDS: Record<JunctionSignKind, ReturnType<typeof junctionSpec>> = {
  stop: junctionSpec("stop"),
  "give-way": junctionSpec("give-way"),
};

/** A far-side building's middle (units): its front 2 m behind the pavement. */
const BUILDING_Y = 56 - (2 + 3) * METRE;

const STANDING: readonly StandingThing[] = [
  // Across the road: a row of dukas and a block, people at their fronts.
  { name: "house-a", x: 15, y: BUILDING_Y, heading: 90 },
  { name: "shop", x: 100, y: BUILDING_Y, heading: 90 },
  { name: "shop", x: 190, y: BUILDING_Y + 1, heading: 90 },
  { name: "block-a", x: 285, y: BUILDING_Y, heading: 90 },
  { name: "shop", x: 380, y: BUILDING_Y + 2, heading: 90 },
  { name: "tree-large", x: -70, y: 0 },
  { name: "tree-round", x: 460, y: 0 },
  { name: "woman-stand", x: 92, y: 44, heading: 100 },
  { name: "man-stand", x: 200, y: 46, heading: 70 },
  { name: "lamp", x: 262, y: 63, heading: 90 },
  // Your side: low things only, so nothing stands between you and the road.
  { name: "lamp", x: 226, y: 176, heading: 180 },
  { name: "man-stand", x: 268, y: 180, heading: 200 },
  { name: "bush", x: 40, y: 206 },
  { name: "bush", x: 92, y: 236 },
  { name: "bush", x: 300, y: 214 },
  // The roadside's life (`verge-life.tsx`): a water tank behind the
  // dukas, hens in front of one, goats on your verge well left of the
  // side road.
  { name: "water-tank", x: 122, y: BUILDING_Y - 50 },
  { name: "chicken", x: 160, y: 40, heading: 30 },
  { name: "chicken", x: 168, y: 43, heading: 190 },
  { name: "goat", x: 18, y: 222, heading: 70 },
  { name: "goat", x: 32, y: 229, heading: 250 },
];

/** A boda boda waiting at the corner for a fare, as at every junction. */
const PARKED_BODA: CastMember = {
  id: "boda-stage",
  look: { boda: true },
  kind: "boda",
  track: [
    { t: 0, x: 248, y: 184, r: -100 },
    { t: 1, x: 248, y: 184, r: -100 },
  ],
};

const SHOT: Shot = {
  box: { x0: 0, x1: 360 / METRE, z0: 0.5, z1: 245 / METRE },
  tall: 3,
  yaw: -22,
  pitch: 36,
  trim: 0.15,
};

/** The gap task's clock runs on (an hour): the strip loops on its own. */
const GAP_SECONDS = Math.round(3600 / PERIOD) * PERIOD;

const CONVOY_LOOKS = ["car-silver", "car-red", "car-white"] as const;

/** Where everything stands before anything moves (the physics' own starts). */
function stillTracks(play: "still" | "wait") {
  const y = play === "wait" ? 175 : 215;
  const hold = (x: number, yy: number, r: number): Track => [
    { t: 0, x, y: yy, r },
    { t: 0.5, x, y: yy, r },
  ];
  return {
    seconds: 0.5,
    tracks: {
      you: hold(151, y, -90),
      matatu: hold(327, 129, 180),
      boda: hold(425, 113, 180),
    } as Record<string, Track>,
  };
}

/** Out of sight until it comes into the picture, behind the matatu. */
const bodaInSight = (k: Key): Key => ({ ...k, o: k.x > 372 ? 0 : 1 });

/**
 * The gap task's strip after Go (`convoyStepper`), driven on as your car's
 * live track is written: everyone moved on to the clock's moment before
 * the picture reads them.
 */
function ConvoyDriver({
  convoy,
  you,
  clock,
}: {
  convoy: ReturnType<typeof convoyStepper>;
  you: Track;
  clock: Clock;
}) {
  useFrame(() => {
    convoy.advance(you, clock.now() + 1 / 30);
  }, -50);
  return null;
}

export function JunctionStage({
  sign,
  label,
  play,
  playKey,
  traffic,
  boda,
  gap,
  flag,
  flagSlot,
  overlay,
  onClock,
  onReady,
  onJoined,
}: JunctionStageProps) {
  // Joining with no press (shown the answer, or a preview): at the first
  // safe gap, never into the traffic.
  const pressedAt = gap?.pressedAt ?? (gap?.joining ? nextSafe(0) : 0);
  const moving = play !== "still" && play !== "wait";
  const run = useLiveRun(`${play}:${boda}:${traffic}`, () => {
    if (!moving) return null;
    const plan = junctionPlan(play, { boda, traffic });
    // Joining, the verdict waits until your car is in its lane.
    return play === "join"
      ? {
          ...plan,
          moment: (r) => {
            const k = r.tracks.you?.at(-1);
            return k && k.t > 0.5 && joined(k.r ?? 0) ? k.t : null;
          },
        }
      : plan;
  });
  const shown = run ?? stillTracks(moving ? "still" : play);
  // In the gap task your car's play starts when Go was pressed: its run's
  // moments on the scene's clock.
  const offset = gap ? pressedAt : 0;
  const you = React.useMemo(
    () =>
      run && offset > 0
        ? run.view(`you@${offset}`, "you", {
            key: (k) => ({ ...k, t: k.t + offset }),
          })
        : { track: shown.tracks.you!, pose: run?.poses.you },
    [run, shown, offset],
  );
  // Once Go is pressed the strip drives as people do: it follows, and
  // eases off for your car, instead of looping through it.
  const convoy = React.useMemo(
    () =>
      gap && (gap.pressedAt !== undefined || gap.joining)
        ? convoyStepper(pressedAt, { join: !!gap.joining })
        : null,
    [gap, pressedAt],
  );
  const followers: readonly Follower[] | null = convoy?.followers ?? null;
  const cast = React.useMemo<CastMember[]>(() => {
    const out: CastMember[] = [
      {
        id: "you",
        look: { vehicle: "you" },
        kind: "car",
        track: you.track,
        pose: you.pose,
      },
    ];
    if (traffic && shown.tracks.matatu) {
      out.push({
        id: "matatu",
        look: { vehicle: "matatu" },
        kind: "matatu",
        track: shown.tracks.matatu,
        pose: run?.poses.matatu,
      });
    }
    if (traffic && boda && shown.tracks.boda) {
      out.push({
        id: "boda",
        look: { boda: true },
        kind: "boda",
        track: run
          ? run.view("boda-in-sight", "boda", { key: bodaInSight }).track
          : shown.tracks.boda.map(bodaInSight),
        pose: run?.poses.boda,
      });
    }
    out.push(PARKED_BODA);
    for (const [i, f] of (followers ?? []).entries()) {
      out.push({
        id: `convoy-${i}`,
        look:
          f.kind === "car"
            ? { vehicle: CONVOY_LOOKS[f.index % CONVOY_LOOKS.length]! }
            : f.kind === "boda"
              ? { boda: true }
              : { vehicle: f.kind },
        kind: f.kind,
        track: f.track,
      });
    }
    return out;
  }, [run, shown, traffic, boda, you, followers]);
  const playback: ScenePlayback = gap
    ? { key: `gap-${gap.run}`, duration: GAP_SECONDS, loop: true }
    : { key: playKey, duration: shown.seconds };
  return (
    <SceneStage
      label={label}
      shot={SHOT}
      ground={GROUNDS[sign]}
      cast={cast}
      standing={STANDING}
      playback={playback}
      run={run}
      runOffset={offset}
      runKey={gap ? `you-${play}-${pressedAt}` : undefined}
      onMoment={onJoined}
      onClock={onClock}
      onReady={onReady}
      flag={flag}
      flagSlot={flagSlot}
      overlay={overlay}
      extras={(clock, tier) => (
        <>
          {convoy ? (
            <ConvoyDriver convoy={convoy} you={you.track} clock={clock} />
          ) : null}
          {/* Power poles along the far pavement, acacias back in the grass. */}
          <PowerLine x0={-30} x1={70} z={56 / METRE + 0.35} />
          <Acacias x0={-45} x1={80} z0={-34} z1={-8} count={10} />
          {/* A billboard on a plot behind the far dukas, its panel over
              their roofs, well past the side road's mouth, facing the
              traffic coming along the far lane. */}
          <SceneBillboard
            x={335 / METRE}
            z={BUILDING_Y / METRE - 8}
            turn={FACES_TRAFFIC}
            scale={0.55}
            tier={tier}
          />
          {/* The sign: on your left, set back down the side road, so it
              never stands over the line or the turn. */}
          {/* The chart's own STOP or GIVE WAY (`chart-sign.tsx`), its
              face's middle 2.6 m up; no caption, since the sign is what
              the question asks about. */}
          <React.Suspense fallback={null}>
            <ChartSign
              slug={sign}
              position={[102 / METRE, 0, 196 / METRE]}
              width={1.5}
              clearance={2.6 - faceHeight(sign, 1.5) / 2}
              tier={tier}
            />
          </React.Suspense>
          {sign === "stop" ? (
            <RoadWord text="STOP" x={150} y={184} width={2.6} />
          ) : null}
          {/* The far lane: traffic going right, for life. */}
          <LoopedVehicle
            look="car-blue"
            y={91}
            x0={57}
            speed={79}
            heading={0}
            clock={clock}
            tier={tier}
          />
          {gap && !followers
            ? CONVOY.map((v, i) => {
                const half = (KIND[v.kind].length * METRE) / 2;
                return (
                  <LoopedVehicle
                    key={v.at}
                    look={
                      v.kind === "car"
                        ? CONVOY_LOOKS[i % CONVOY_LOOKS.length]!
                        : v.kind
                    }
                    // The strip's numbers are each vehicle's nose.
                    x0={ENTRY_X + v.at + half}
                    y={CONVOY_Y[v.kind]}
                    speed={-SPEED}
                    heading={180}
                    clock={clock}
                    tier={tier}
                  />
                );
              })
            : null}
        </>
      )}
    />
  );
}

/** A word painted on the road (STOP before the line), read from your car. */
function RoadWord({
  text,
  x,
  y,
  width,
}: {
  text: string;
  /** Its middle (units). */
  x: number;
  y: number;
  /** Metres across; the letters are drawn long, as on a road. */
  width: number;
}) {
  const texture = React.useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ecebe4";
    ctx.globalAlpha = 0.92;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 96px system-ui, -apple-system, Arial, sans-serif";
    ctx.translate(128, 128);
    ctx.scale(1, 2.2);
    ctx.fillText(text, 0, 0, 236);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text]);
  React.useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh
      position={[x / METRE, 0.025, y / METRE]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
    >
      <planeGeometry args={[width, width]} />
      <meshStandardMaterial
        map={texture}
        transparent
        depthWrite={false}
        roughness={0.7}
      />
    </mesh>
  );
}
