/**
 * Traffic lights at a junction, in 3D on the scenes' stage
 * (`world3d/scene-stage.tsx`; lesson 1.2), a custom block.
 * Kenya drives on the left: your car comes from the left of the picture in
 * the upper lane, and the stop line is before the cross road.
 *
 * - `mode="watch"`: the learner changes the light, one signal at a time, and
 *   sees what a driver does at each. Done once all four have shown.
 * - `mode="amber"` (the default): the light turns amber as the car comes
 *   up, `distance="far"`, `"close"` (both leave room to stop) or
 *   `"tooClose"` (8 m: no car stops in that from 50 km/h). Brake or keep
 *   going? The law (Traffic Signs Rules, r. 11(d)): stop at the line,
 *   unless you are too close to stop safely when amber first shows. The
 *   scene plays the answer out, right or wrong. `predict` makes it a guess.
 *
 * `<LightArt show="red amber" />` is the same signal head, inline, for a
 * card or an option. The rules are `app/lib/lesson/lights.ts`.
 */
import "./traffic-lights.css";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { TrafficSignal } from "@workspace/ui/components/brand/traffic-loader";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import * as THREE from "three";

import {
  AMBER_AT,
  type AmberCall,
  amberCall,
  type AmberDistance,
  type Lamp,
  nextSignal,
  parseLamps,
  type Signal,
  SIGNAL_LAMPS,
  SIGNAL_ORDER,
  signalOf,
  SIGNALS,
} from "~/lib/lesson/lights";
import { trueFalseScore } from "~/lib/lesson/score";
import { KIND, restHeight } from "~/lib/lesson/sim/drive";
import type { LiveRun } from "~/lib/lesson/sim/live-run";
import type { Key } from "~/lib/lesson/sim/track";
import {
  amberRun,
  arriveRun,
  CROSS_GREEN,
  DRAWN_SIZE,
  type LightsRun,
  LINE,
  standingRun,
  triggerFront,
  U,
  WAITING,
  watchRun,
} from "~/lib/lesson/traffic-lights-physics";
import { playSfx } from "~/lib/sounds";

import { useRevealRef } from "../glide";
import { GatedAnswers } from "../kit/answer-gate";
import { AnswerButton, type AnswerState, Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import type { Clock } from "../world3d/actors";
import { useClockValue } from "../world3d/block-clock";
import { FACES_TRAFFIC, SceneBillboard } from "../world3d/brand-billboard";
import type { Shot } from "../world3d/camera";
import type { CastMember, StandingThing } from "../world3d/cast";
import {
  FlatGround,
  type GroundSpec,
  slabHeightAt,
} from "../world3d/flat-ground";
import { type LaneLine, LaneLines } from "../world3d/lane-lines";
import { SceneFlag } from "../world3d/scene-flag";
import { SceneMomentContext, useMomentWait } from "../world3d/scene-moment";
import { SceneStage } from "../world3d/scene-stage";
import { SignalPost } from "../world3d/signal-head";
import { useLiveRun } from "../world3d/use-run";
import { REVEAL_AFTER } from "./scene-choice";

// ---- the signal head ------------------------------------------------------

/**
 * A signal head: the house traffic light (the loader's, `TrafficSignal`),
 * its lit lamps glowing. Sized by height; the width follows.
 */
export function SignalHead({
  lamps,
  size = "md",
  label,
  className,
}: {
  lamps: readonly Lamp[];
  size?: "sm" | "md" | "lg";
  /** Accessible name; defaults to the signal's own. */
  label?: string;
  className?: string;
}) {
  const signal = signalOf(lamps);
  return (
    <span
      role="img"
      aria-label={
        label ?? (signal ? `${SIGNALS[signal].name} light` : "Traffic light")
      }
      className={cn(
        "tl-head inline-block shrink-0 align-middle",
        size === "sm" && "h-16",
        size === "md" && "h-28",
        size === "lg" && "h-40",
        className,
      )}
    >
      <TrafficSignal lit={lamps} className="h-full w-auto" />
    </span>
  );
}

/** `<LightArt show="red amber" />`: a signal, inline in any block. */
export function LightArt({
  show,
  label,
  size = "md",
}: {
  show?: string;
  label?: string;
  size?: "sm" | "md" | "lg";
}) {
  return <SignalHead lamps={parseLamps(show)} label={label} size={size} />;
}

// ---- the road -------------------------------------------------------------

/*
 * The junction is laid out on the flat as the drawing from above was, in
 * the physics' units (`U` a metre): your road left to right at y 45 to
 * 105 (your lane's middle y 60), the cross road x 276 to 336 (the
 * matatu's lane x 321), your stop line at x 270. The runs drive the cars
 * bigger than life (`DRAWN_SIZE`, so the lesson's 60 m and 30 m are true
 * metres and the 2D cars touched where they were drawn touching); the 3D
 * picture draws them true to life, each with its front where the run's
 * front is (`frontFirst`), so a car still stops at the line.
 */

/** The lazy loader waits on nothing: the 3D stage loads its own models. */
export const PICTURES: readonly string[] = [];

const RUN_ON = { x0: -1400, x1: 1800, y0: -1100, y1: 1300 } as const;
const ROAD = { top: 45, bottom: 105, middle: 75 } as const;
const CROSS = { left: 276, right: 336, middle: 306 } as const;
/** Pavements: 12 units (3.2 m) wide, a kerb high. */
const P = 12;

const GROUND: GroundSpec = {
  metre: U,
  // The grass runs out round the junction's middle.
  width: 420,
  height: 70,
  surfaces: [
    // Red murram behind the pavements, where the dukas front the road.
    {
      kind: "earth",
      x: RUN_ON.x0,
      y: ROAD.top - P - 26,
      w: RUN_ON.x1 - RUN_ON.x0,
      h: 26,
    },
    {
      kind: "earth",
      x: RUN_ON.x0,
      y: ROAD.bottom + P,
      w: RUN_ON.x1 - RUN_ON.x0,
      h: 18,
    },
    {
      kind: "tar",
      x: CROSS.left,
      y: RUN_ON.y0,
      w: CROSS.right - CROSS.left,
      h: RUN_ON.y1 - RUN_ON.y0,
    },
    {
      kind: "tar",
      x: RUN_ON.x0,
      y: ROAD.top,
      w: RUN_ON.x1 - RUN_ON.x0,
      h: ROAD.bottom - ROAD.top,
    },
  ],
  slabs: [
    // The four corners' pavements, along both roads.
    { x: RUN_ON.x0, y: ROAD.top - P, w: CROSS.left - P - RUN_ON.x0, h: P },
    { x: CROSS.left - P, y: RUN_ON.y0, w: P, h: ROAD.top - RUN_ON.y0 },
    { x: CROSS.right, y: RUN_ON.y0, w: P, h: ROAD.top - RUN_ON.y0 },
    {
      x: CROSS.right + P,
      y: ROAD.top - P,
      w: RUN_ON.x1 - CROSS.right - P,
      h: P,
    },
    { x: RUN_ON.x0, y: ROAD.bottom, w: CROSS.left - P - RUN_ON.x0, h: P },
    { x: CROSS.left - P, y: ROAD.bottom, w: P, h: RUN_ON.y1 - ROAD.bottom },
    { x: CROSS.right, y: ROAD.bottom, w: P, h: RUN_ON.y1 - ROAD.bottom },
    {
      x: CROSS.right + P,
      y: ROAD.bottom,
      w: RUN_ON.x1 - CROSS.right - P,
      h: P,
    },
  ].map((s) => ({ ...s, kind: "paving" as const })),
};

/** Units to metres, for the markings' dashes. */
const m = (units: number) => units / U;

const LINES: readonly LaneLine[] = [
  // Centre lines: yellow, as on two-way roads.
  {
    from: { x: RUN_ON.x0, y: ROAD.middle },
    to: { x: 270, y: ROAD.middle },
    colour: "yellow",
    dash: [m(14), m(10)],
  },
  {
    from: { x: 342, y: ROAD.middle },
    to: { x: RUN_ON.x1, y: ROAD.middle },
    colour: "yellow",
    dash: [m(14), m(10)],
  },
  {
    from: { x: CROSS.middle, y: RUN_ON.y0 },
    to: { x: CROSS.middle, y: 40 },
    colour: "yellow",
    dash: [m(10), m(8)],
  },
  {
    from: { x: CROSS.middle, y: 110 },
    to: { x: CROSS.middle, y: RUN_ON.y1 },
    colour: "yellow",
    dash: [m(10), m(8)],
  },
  // Your stop line, and the cross road's (where the matatu waits).
  { from: { x: LINE + 2, y: 46 }, to: { x: LINE + 2, y: 75 }, width: 0.45 },
  { from: { x: CROSS.middle, y: 40 }, to: { x: 335, y: 40 }, width: 0.45 },
];

const GROUND_DRAWN = {
  draw: (
    <>
      <FlatGround spec={GROUND} />
      <LaneLines lines={LINES} metre={U} />
    </>
  ),
  at: (x: number, z: number) => slabHeightAt(GROUND, x, z),
};

/** The far side: dukas and a block with their backs to the fields; trees. */
const STANDING: readonly StandingThing[] = [
  { name: "tree-large", x: -40, y: -4 },
  { name: "shop", x: 30, y: 12 },
  { name: "shop", x: 100, y: 12 },
  { name: "block-a", x: 170, y: 6 },
  { name: "tree-small", x: 226, y: 16 },
  { name: "lamp", x: 200, y: 36 },
  { name: "shop", x: 392, y: 12 },
  { name: "house-a", x: 462, y: 8 },
  { name: "man-stand", x: 122, y: 27, heading: 60 },
  { name: "woman2-stand", x: 58, y: 28, heading: 100 },
  // The near pavement: low things only, the road shows over them.
  { name: "woman-stand", x: 232, y: 113, heading: 270 },
  { name: "bush", x: 60, y: 128 },
  { name: "bush", x: 180, y: 130 },
  { name: "bush", x: 390, y: 128 },
  // The roadside's life (`verge-life.tsx`): a water tank behind the first
  // duka, goats on your verge well before the junction.
  { name: "water-tank", x: 42, y: -38 },
  { name: "goat", x: 92, y: 140, heading: 60 },
  { name: "goat", x: 104, y: 146, heading: 240 },
];

/** A boda boda at the dukas, its rider waiting for a fare. */
const BODA: CastMember = {
  id: "boda-waiting",
  look: { boda: true },
  kind: "boda",
  track: [
    { t: 0, x: 78, y: 26, r: 20 },
    { t: 1, x: 78, y: 26, r: 20 },
  ],
};

/** A man walking along the near pavement, away to the left. */
function walker(seconds: number): CastMember {
  const pace = 1.3 * U;
  return {
    id: "walker",
    look: { person: "man" },
    kind: "walker",
    track: [
      { t: 0, x: 150, y: 112, r: 180 },
      { t: seconds, x: 150 - pace * seconds, y: 112, r: 180 },
    ],
  };
}

/**
 * The runs' cars are bigger than life: drawn true, with the front where
 * the run's front is (it is the front that stops at the line).
 */
function frontFirstKey(k: Key, kind: "car" | "matatu"): Key {
  const d = (KIND[kind].length * U * (DRAWN_SIZE - 1)) / 2;
  const r = ((k.r ?? 0) * Math.PI) / 180;
  return { ...k, x: k.x + Math.cos(r) * d, y: k.y + Math.sin(r) * d };
}

/** The run's pose for a car drawn true: level on its springs, its wheels turning at their own size. */
function trueToLifeInto(out: number[], kind: "car" | "matatu") {
  out[0] = restHeight(kind);
  out[3] = (out[3] ?? 0) * DRAWN_SIZE;
}

/** Your car and the matatu as the picture draws them, from the live run. */
function drawn(run: LiveRun, id: "you" | "matatu") {
  const kind = id === "you" ? "car" : "matatu";
  return run.view(`drawn:${id}`, id, {
    key: (k) => frontFirstKey(k, kind),
    pose: (_p, out) => trueToLifeInto(out, kind),
  });
}

/** Where each signal post stands (m) and which ways its heads face. */
const MINE = { x: (LINE - 2) / U, z: 39 / U } as const;
const ACROSS = { x: 342 / U, z: 39 / U } as const;
/** Yours faces your approach (a little toward your lane); the cross road's faces up it. */
const MINE_FACES = [-Math.PI / 2 + 0.25] as const;
const ACROSS_FACES = [-Math.PI / 2 + 0.12, Math.PI] as const;

/** The signals drawn half as big again as life, so their lamps read on a phone. */
const SIGNAL_SCALE = 1.5;

/** What your light shows at a moment of the run. */
const signalAt = (run: LightsRun, t: number): Signal =>
  run.then && t >= run.then.at ? run.then.signal : run.signal;

/** The cross road's light: red while you may go, green a second after yours is red. */
function crossAt(run: LightsRun, t: number): readonly Lamp[] {
  const now = signalAt(run, t);
  if (now !== "red") return ["red"];
  if (run.then?.signal === "red") return t >= CROSS_GREEN ? ["green"] : ["red"];
  return ["green"];
}

let alertTexture: THREE.Texture | null = null;
/** The "!" where it went wrong: a red disc, drawn once. */
function alertMap() {
  if (alertTexture) return alertTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#e5484d";
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 92px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", 64, 70);
  alertTexture = new THREE.CanvasTexture(c);
  alertTexture.colorSpace = THREE.SRGBColorSpace;
  return alertTexture;
}

/** Over the junction's middle from the moment it went wrong. */
function AlertMark({ at, clock }: { at: number; clock: Clock }) {
  const ref = React.useRef<THREE.Sprite>(null);
  const material = React.useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: alertMap(),
        depthTest: false,
        transparent: true,
      }),
    [],
  );
  useFrame(() => {
    if (ref.current) ref.current.visible = clock.now() >= at;
  });
  return (
    <sprite
      ref={ref}
      material={material}
      position={[CROSS.middle / U, 5.5, ROAD.middle / U]}
      scale={2.4}
      renderOrder={10}
    />
  );
}

/** The distance to the line, on the road and over it, while you decide. */
function Measure({ front, metres }: { front: number; metres: number }) {
  const lines = React.useMemo<LaneLine[]>(
    () => [
      {
        from: { x: front + 3, y: 50 },
        to: { x: LINE, y: 50 },
        width: 0.3,
        dash: [0.8, 0.8],
      },
    ],
    [front],
  );
  return (
    <>
      <LaneLines lines={lines} metre={U} />
      <Html
        position={[(front + LINE) / 2 / U, 1.6, 50 / U]}
        center
        zIndexRange={[20, 0]}
        className="tl-measure pointer-events-none"
      >
        <span className="rounded-soft bg-[#16181c]/90 px-2 py-0.5 text-[13px] font-bold whitespace-nowrap text-white">
          {metres} m to the line
        </span>
      </Html>
    </>
  );
}

/** The part of the flat the picture shows (units): where the run starts to past the junction. */
export type RoadView = { from: number; to: number };

function shotOf(view: RoadView): Shot {
  return {
    // From the dukas' fronts on the far side to the near pavement.
    box: { x0: view.from / U, x1: view.to / U, z0: -8 / U, z1: 116 / U },
    tall: 3,
    yaw: -16,
    pitch: 36,
    trim: 0.12,
  };
}

function Road({
  run,
  play,
  still,
  measure,
  label,
  view,
  head = true,
  onClock: tell,
  onMoment,
}: {
  /** The run's moment has been shown (a car come up to the light). */
  onMoment?: () => void;
  /** Also hands the picture's clock to the block (seconds into the run). */
  onClock?: (now: () => number) => void;
  run: LightsRun;
  /** Start again whenever this changes. */
  play: string;
  /** Show how it ends, without the journey. */
  still?: boolean;
  /** The distance to the line, drawn while the learner decides (metres). */
  measure?: number;
  label: string;
  view: RoadView;
  /** The big signal head over the picture (not when one is shown beside). */
  head?: boolean;
}) {
  // The light is read from the picture's own clock: it changes exactly
  // when the picture says, and stands while the scene is still loading.
  const now = React.useRef<(() => number) | null>(null);
  const onClock = React.useCallback(
    (n: () => number) => {
      now.current = n;
      tell?.(n);
    },
    [tell],
  );
  const signal = useClockValue(
    now,
    (t) => signalAt(run, t),
    Boolean(run.then) && !still,
    `${play}-${still}`,
  );
  const lamps = SIGNAL_LAMPS[signal];
  // The traffic, played live by the physics (`traffic-lights-physics.ts`).
  const live = useLiveRun(run.id, () => run.plan);
  const cast = React.useMemo<CastMember[]>(() => {
    const you = live
      ? drawn(live, "you")
      : {
          track: (run.still ?? []).map((k) => frontFirstKey(k, "car")),
          pose: undefined,
        };
    const out: CastMember[] = [
      BODA,
      walker(run.seconds),
      {
        id: "you",
        look: { vehicle: "you" },
        kind: "car",
        track: you.track,
        pose: you.pose,
      },
    ];
    if (live?.tracks.matatu) {
      const matatu = drawn(live, "matatu");
      out.push({
        id: "matatu",
        look: { vehicle: "matatu" },
        kind: "matatu",
        track: matatu.track,
        pose: matatu.pose,
      });
    }
    return out;
  }, [run, live]);
  const shot = React.useMemo(() => shotOf(view), [view]);
  const mineLamps = React.useCallback(
    (t: number) => SIGNAL_LAMPS[signalAt(run, t)],
    [run],
  );
  const acrossLamps = React.useCallback((t: number) => crossAt(run, t), [run]);
  // What went wrong, once the run has shown it (`useLiveRun` hears it).
  const flag = live?.flag ?? null;

  return (
    <SceneStage
      label={label}
      metre={U}
      shot={shot}
      ground={GROUND_DRAWN}
      cast={cast}
      standing={STANDING}
      playback={{ key: play, duration: run.seconds, finished: Boolean(still) }}
      run={live}
      onMoment={onMoment}
      onClock={onClock}
      flagSlot={(f) => <SceneFlag delay={f.delay}>{f.text}</SceneFlag>}
      extras={(clock, tier) => (
        <>
          {/* A billboard on a plot behind the far shops, its panel over
              their roofs, well before the stop line (never in the
              junction), facing the traffic coming along your lane. */}
          <SceneBillboard
            x={m(135)}
            z={m(-60)}
            turn={FACES_TRAFFIC}
            scale={0.55}
            tier={tier}
          />
          <SignalPost
            x={MINE.x}
            z={MINE.z}
            y={0.15}
            faces={MINE_FACES}
            lamps={mineLamps}
            clock={clock}
            tier={tier}
            scale={SIGNAL_SCALE}
          />
          <SignalPost
            x={ACROSS.x}
            z={ACROSS.z}
            y={0.15}
            faces={ACROSS_FACES}
            lamps={acrossLamps}
            clock={clock}
            tier={tier}
            scale={SIGNAL_SCALE}
          />
          {flag ? <AlertMark at={flag.at} clock={clock} /> : null}
          {measure && signal === "amber" ? (
            <Measure front={run.front} metres={measure} />
          ) : null}
        </>
      )}
      overlay={() =>
        head ? (
          <SignalHead
            lamps={lamps}
            size="md"
            // On a phone, smaller and down in the near verge's left corner:
            // clear of the flag (top left), your car, the junction (right)
            // and the loading badge (bottom right).
            className="absolute top-2 right-2 origin-top-right shadow-md max-sm:top-auto max-sm:right-auto max-sm:bottom-1.5 max-sm:left-1.5 max-sm:origin-bottom-left max-sm:scale-[0.5]"
          />
        ) : null
      }
    />
  );
}

// ---- watch: change the light yourself --------------------------------------

type WatchState = { signal: Signal; seen: Signal[] };

/** From where the next car comes up to the light, to past the junction. */
const WATCH_VIEW: RoadView = { from: 20, to: 400 };

/** What the watched car does for a signal: green lets it go, amber stops the next one. */
function watchScene(signal: Signal): LightsRun {
  if (signal === "green" || signal === "amber") return watchRun(signal);
  return standingRun(WAITING, signal);
}

function WatchTask({ children }: { children?: React.ReactNode }) {
  const block = useBlock();
  const [s, setS] = React.useState<WatchState>(
    () =>
      (block.savedState as WatchState | undefined) ?? {
        signal: "red",
        seen: ["red"],
      },
  );
  const [moved, setMoved] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  const all = s.seen.length >= SIGNAL_ORDER.length;

  // The next signal is worked out here, not in a state updater: saving it
  // updates the player, which must not happen while React renders.
  const change = React.useCallback(() => {
    if (sound) playSfx("whoosh");
    setMoved(true);
    const signal = nextSignal(s.signal);
    const next = {
      signal,
      seen: s.seen.includes(signal) ? s.seen : [...s.seen, signal],
    };
    setS(next);
    save(next);
  }, [sound, save, s]);

  React.useEffect(() => {
    if (!active || result) return;
    if (all) {
      complete(
        { score: 100, tries: 0, revealed: false },
        {
          tone: "neutral",
          title: "That is the whole cycle.",
          message:
            "Red, red and amber, green, amber, and back to red. Only one of the four lets you go.",
        },
      );
    } else {
      setFooter({
        tone: "neutral",
        message: `Change the light until you have seen all four (${s.seen.length} of 4).`,
        primary: { label: "Change the light", onClick: change },
      });
    }
  }, [active, result, all, s.seen.length, complete, setFooter, change]);

  const now = SIGNALS[s.signal];
  // What the new signal means: in view each time the light changes.
  const said = useRevealRef<HTMLDivElement>(s.signal);
  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <Road
        play={s.signal}
        head={false}
        run={watchScene(s.signal)}
        still={!moved}
        view={WATCH_VIEW}
        label={`A car at a junction with traffic lights. The light is ${now.name.toLowerCase()}.`}
      />
      <div ref={said} className="flex items-center gap-4" aria-live="polite">
        <SignalHead lamps={SIGNAL_LAMPS[s.signal]} size="lg" />
        <div className="min-w-0">
          <p className="m-0 font-display text-[24px] leading-tight font-semibold text-ink">
            {now.name}
          </p>
          <p className="m-0 mt-0.5 text-[17px] leading-snug font-semibold text-ink">
            {now.means}
          </p>
          <p className="m-0 mt-0.5 text-[15px] leading-snug text-ink-2">
            {now.driver}
          </p>
        </div>
      </div>
      <ol className="m-0 flex list-none gap-2 p-0">
        {SIGNAL_ORDER.map((signal) => (
          <li
            key={signal}
            className={cn(
              "flex flex-1 justify-center rounded-soft border py-2",
              s.signal === signal
                ? "border-state-now bg-state-now-soft"
                : "border-line",
              !s.seen.includes(signal) && !block.settled && "opacity-35",
            )}
          >
            <SignalHead lamps={SIGNAL_LAMPS[signal]} size="sm" />
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---- amber: brake or keep going? -------------------------------------------

/** From where the amber shows (the car comes up from off the left), to past the junction. */
const AMBER_VIEW: Record<AmberDistance, RoadView> = {
  far: { from: 24, to: 372 },
  close: { from: 120, to: 372 },
  tooClose: { from: 190, to: 372 },
};

const CALLS: readonly { call: AmberCall; label: string }[] = [
  { call: "brake", label: "Brake and stop at the line" },
  { call: "go", label: "Keep going" },
];

const SAID: Record<AmberDistance, Record<AmberCall, string>> = {
  far: {
    brake:
      "You had 60 m and needed about 24. Amber means stop at the line, and you did.",
    go: "You had room to stop. The light was red before you reached the line, and the cross road had green.",
  },
  close: {
    brake:
      "It felt late, but 30 m was room enough: you needed about 24. Amber means stop at the line.",
    go: "You had room to stop, and did not. The light went red with you still in the junction, as the cross road got its green.",
  },
  tooClose: {
    brake:
      "From 8 m at 50 nobody stops before the line: it takes about 24. You stopped in the middle of the junction, in the cross road's way.",
    go: "Right. At 8 m you could not stop safely before the line, so the law lets you go on. You were clear long before the cross road's green.",
  },
};

/** The scene for a call (or for the moment of deciding, `null`). */
function amberScene(
  distance: AmberDistance,
  call: AmberCall | null,
  how: "arrive" | "still" | "play",
): { run: LightsRun; still: boolean } {
  if (call === null) {
    return how === "arrive"
      ? { run: arriveRun(distance), still: false }
      : { run: standingRun(triggerFront(distance), "amber"), still: true };
  }
  return { run: amberRun(distance, call), still: how === "still" };
}

function AmberTask({
  distance,
  predict,
  why,
  children,
}: {
  distance: AmberDistance;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const right = amberCall(AMBER_AT[distance]);
  // The car drives up once, the first time the block is met; the answers
  // wait until it has (watch first, then answer).
  const [arrives] = React.useState(
    () => block.active && block.savedState === undefined,
  );
  const [arrived, setArrived] = React.useState(!arrives);
  const waiting = !arrived && !block.settled && !block.preview;
  // Going on is judged by what the light and the cross road did: the
  // verdict waits for red and for whatever the run shows, as the picture
  // shows it. A stop needs only the usual beat.
  const seen = useMomentWait(REVEAL_AFTER);
  const q = useQuestion<AmberCall>({
    block,
    predict,
    why,
    ready: (a) => a !== null && !waiting,
    judge: (call) => ({
      right: predict ? true : call === right,
      message: SAID[distance][call],
    }),
    score: trueFalseScore,
    reveal: SAID[distance][right],
    // The verdict lands once the car has met the light (going on, once
    // it is red and whatever happens has); two answers, so a wrong one is
    // shown up rather than retried.
    revealAfter: (call) => (call === "go" ? seen.wait() : REVEAL_AFTER),
    choices: 2,
  });

  const answered =
    q.phase === "right" || q.phase === "wrong" || q.phase === "watching";
  // Show me plays the right call; a wrong call stays on screen as it lands.
  const call =
    q.phase === "revealed" && (q.shown || q.answer === null)
      ? right
      : answered || q.phase === "revealed"
        ? q.answer
        : null;
  const shown = call ?? (block.settled ? right : null);
  const scene = amberScene(
    distance,
    shown,
    shown === null
      ? arrives && q.misses === 0
        ? "arrive"
        : "still"
      : block.status === "active" && !block.preview
        ? "play"
        : "still",
  );

  const stateOf = (c: AmberCall): AnswerState => {
    const picked = q.answer === c;
    if (predict) return picked ? "picked" : "idle";
    if (q.wrongShown && picked && c !== right) return "wrong";
    if (q.showAnswer && c === right) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(c) ? "ruled" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <SceneMomentContext value={seen.reached}>
        <Road
          // One run per Check: the verdict landing does not restart it.
          play={`${q.phase === "answering" ? "idle" : "play"}-${q.checks}`}
          // The car has come up to where the amber shows: now answer.
          onMoment={arrived ? undefined : () => setArrived(true)}
          run={scene.run}
          view={AMBER_VIEW[distance]}
          still={scene.still}
          measure={shown === null ? AMBER_AT[distance] : undefined}
          label={`Your car is ${AMBER_AT[distance]} metres from the stop line at 50 km/h when the light turns amber.`}
        />
      </SceneMomentContext>
      <Prompt>{children}</Prompt>
      <GatedAnswers open={!waiting} reason="Watch the car come up first">
        <div role="group" className="grid grid-cols-2 gap-3">
          {CALLS.map(({ call: c, label }) => (
            <AnswerButton
              key={c}
              state={stateOf(c)}
              disabled={q.locked}
              onClick={() => q.setAnswer(c)}
              className="justify-center text-center"
            >
              {label}
            </AnswerButton>
          ))}
        </div>
      </GatedAnswers>
    </div>
  );
}

export function TrafficLights({
  mode = "amber",
  distance = "far",
  predict,
  why,
  children,
}: {
  id: string;
  mode?: "watch" | "amber";
  distance?: AmberDistance;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  return mode === "watch" ? (
    <WatchTask>{children}</WatchTask>
  ) : (
    <AmberTask distance={distance} predict={predict} why={why}>
      {children}
    </AmberTask>
  );
}
