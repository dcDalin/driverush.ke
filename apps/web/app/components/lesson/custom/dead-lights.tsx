/**
 * A crossroads whose traffic lights are not working, in 3D on the scenes'
 * stage (`world3d/scene-stage.tsx`; lesson 1.3), a custom block. The handbook's rule (p. 42): stop at the
 * intersection, and proceed when you know other turning and approaching
 * vehicles, bicycles or pedestrians have stopped.
 *
 * - `mode="choose"` (the default): a question with `<Option outcome>`s,
 *   played out right or wrong: `through` (everyone drives in at once) or
 *   `stop` (everyone stops, then goes one at a time). `quiet` leaves only a
 *   matatu, which comes late: the junction that "looks empty". `predict`
 *   makes it a guess.
 * - `mode="go"`: you have stopped; others come, cross and stop. Press Go
 *   when everyone else has stopped (`app/lib/lesson/dead-lights.ts`).
 */
import "./scenes.css";

import { Slider } from "@workspace/ui/components/ui/slider";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import type { BoardTier } from "~/lib/board/quality";
import {
  type Actor as LoopActor,
  ACTORS,
  goodMoment,
  JUNCTION,
  PERIOD,
  YAW,
  YOU,
  YOUR_LINE,
} from "~/lib/lesson/dead-lights";
import {
  choosePlan,
  GO_LOOP_FROM,
  goLoopPlan,
  goLoopViews,
  type LoopId,
  seenMoving,
  yourMovePlan,
} from "~/lib/lesson/dead-lights-physics";
import { judgedAt } from "~/lib/lesson/reaction";
import { trueFalseScore } from "~/lib/lesson/score";
import { METRE } from "~/lib/lesson/sim/drive";
import type { Track } from "~/lib/lesson/sim/track";

import { Prompt, promptOf } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { whyWith } from "../why";
import { type Clock, Vehicle } from "../world3d/actors";
import { FACES_TRAFFIC, SceneBillboard } from "../world3d/brand-billboard";
import type { Shot } from "../world3d/camera";
import type { CastMember, StandingThing } from "../world3d/cast";
import { StreetLight } from "../world3d/dukas";
import {
  FlatGround,
  type GroundSpec,
  slabHeightAt,
} from "../world3d/flat-ground";
import { type LaneLine, LaneLines } from "../world3d/lane-lines";
import { SceneFlag } from "../world3d/scene-flag";
import { SceneStage } from "../world3d/scene-stage";
import { SignalPost } from "../world3d/signal-head";
import { LiveSim } from "../world3d/sim-world";
import { useLiveRun } from "../world3d/use-run";
import { ClockDriver, useSceneClock } from "../world3d/use-scene-clock";
import { SceneChoice, type ScenePlay } from "./scene-choice";

type Outcome = "through" | "stop";

export function DeadLights({
  mode = "choose",
  predict,
  quiet,
  why,
  children,
}: {
  id: string;
  mode?: "choose" | "go";
  predict?: boolean;
  /** Only a matatu, and it comes late: the junction looks empty. */
  quiet?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  if (mode === "go") return <GoTask why={why}>{children}</GoTask>;
  return (
    <SceneChoice<Outcome>
      predict={predict}
      why={why}
      scene={(play) => <ChooseScene play={play} quiet={Boolean(quiet)} />}
    >
      {children}
    </SceneChoice>
  );
}

// ---- the picture ------------------------------------------------------------

const { width: W, height: H, cx, cy, road } = JUNCTION;
const HALF = road / 2;
const LEFT = cx - HALF;
const RIGHT = cx + HALF;
const TOP = cy - HALF;
const BOTTOM = cy + HALF;
/** Pavements: 12 units wide, a kerb high. */
const P = 12;
/** How far the roads run on past the slab (units), so no end shows. */
const RUN_ON = { x0: -1400, x1: 1800, y0: -1100, y1: 1400 } as const;

/** The lazy loader waits on nothing: the 3D stage loads its own models. */
export const PICTURES: readonly string[] = [];

const GROUND: GroundSpec = {
  metre: METRE,
  width: W,
  height: H,
  surfaces: [
    // Red murram round the corners, between the pavements and the grass.
    ...[
      { x: RUN_ON.x0, y: TOP - P - 30, w: LEFT - P - RUN_ON.x0 + 30, h: 30 },
      { x: RIGHT + P - 30, y: TOP - P - 30, w: RUN_ON.x1 - RIGHT, h: 30 },
      { x: LEFT - P - 30, y: RUN_ON.y0, w: 30, h: TOP - RUN_ON.y0 },
      { x: RIGHT + P, y: RUN_ON.y0, w: 30, h: TOP - RUN_ON.y0 },
      { x: RUN_ON.x0, y: BOTTOM + P, w: LEFT - RUN_ON.x0, h: 22 },
      { x: RIGHT, y: BOTTOM + P, w: RUN_ON.x1 - RIGHT, h: 22 },
    ].map((r) => ({ ...r, kind: "earth" as const })),
    {
      kind: "tar",
      x: LEFT,
      y: RUN_ON.y0,
      w: road,
      h: RUN_ON.y1 - RUN_ON.y0,
    },
    {
      kind: "tar",
      x: RUN_ON.x0,
      y: TOP,
      w: RUN_ON.x1 - RUN_ON.x0,
      h: road,
    },
  ],
  // Pavements round each corner, along both roads.
  slabs: [
    { x: RUN_ON.x0, y: TOP - P, w: LEFT - RUN_ON.x0, h: P },
    { x: LEFT - P, y: RUN_ON.y0, w: P, h: TOP - P - RUN_ON.y0 },
    { x: RIGHT, y: TOP - P, w: RUN_ON.x1 - RIGHT, h: P },
    { x: RIGHT, y: RUN_ON.y0, w: P, h: TOP - P - RUN_ON.y0 },
    { x: RUN_ON.x0, y: BOTTOM, w: LEFT - RUN_ON.x0, h: P },
    { x: LEFT - P, y: BOTTOM + P, w: P, h: RUN_ON.y1 - BOTTOM - P },
    { x: RIGHT, y: BOTTOM, w: RUN_ON.x1 - RIGHT, h: P },
    { x: RIGHT, y: BOTTOM + P, w: P, h: RUN_ON.y1 - BOTTOM - P },
  ].map((s) => ({ ...s, kind: "paving" as const })),
};

const m = (units: number) => units / METRE;
const DASH = [m(12), m(9)] as const;

const LINES: readonly LaneLine[] = [
  // The yellow line down the middle of each arm.
  {
    from: { x: cx, y: RUN_ON.y0 },
    to: { x: cx, y: TOP - 28 },
    colour: "yellow",
    dash: DASH,
  },
  {
    from: { x: cx, y: BOTTOM + 8 },
    to: { x: cx, y: RUN_ON.y1 },
    colour: "yellow",
    dash: DASH,
  },
  {
    from: { x: RUN_ON.x0, y: cy },
    to: { x: LEFT - 8, y: cy },
    colour: "yellow",
    dash: DASH,
  },
  {
    from: { x: RIGHT + 8, y: cy },
    to: { x: RUN_ON.x1, y: cy },
    colour: "yellow",
    dash: DASH,
  },
  // Where each arm stops.
  ...(
    [
      [LEFT, YOUR_LINE, cx, YOUR_LINE],
      [cx, TOP - 26, RIGHT, TOP - 26],
      [RIGHT + 4, cy, RIGHT + 4, BOTTOM],
      [LEFT - 4, TOP, LEFT - 4, cy],
    ] as const
  ).map(([x1, y1, x2, y2]) => ({
    from: { x: x1, y: y1 },
    to: { x: x2, y: y2 },
    width: 0.4,
  })),
  // The crossing on the far arm.
  ...Array.from({ length: 7 }, (_, i) => ({
    from: { x: LEFT + 6.5 + i * 11, y: TOP - 21 },
    to: { x: LEFT + 6.5 + i * 11, y: TOP - 4 },
    width: m(7),
  })),
];

const GROUND_DRAWN = {
  draw: (
    <>
      <FlatGround spec={GROUND} />
      <LaneLines lines={LINES} metre={METRE} />
    </>
  ),
  at: (x: number, z: number) => slabHeightAt(GROUND, x, z),
};

/**
 * A town junction: a block of flats and dukas on the far corners and on
 * along the roads, people waiting, trees. The near corners stay low, so
 * the junction shows over them.
 */
const STANDING: readonly StandingThing[] = [
  { name: "tree-small", x: 16, y: 14 },
  { name: "block-a", x: 66, y: 50 },
  { name: "shop", x: -40, y: 54 },
  { name: "shop", x: -130, y: 54 },
  { name: "house-a", x: 296, y: 50 },
  { name: "tree-oak", x: 350, y: 40 },
  { name: "shop", x: 430, y: 54 },
  { name: "shop", x: 520, y: 54 },
  { name: "tree-round", x: 110, y: -40 },
  { name: "tree-palm", x: 260, y: -50 },
  { name: "man-stand", x: RIGHT + 8, y: TOP - 6, heading: 200 },
  { name: "woman2-stand", x: 20, y: TOP - 18, heading: 80 },
  { name: "man-stand", x: 104, y: TOP - 20, heading: 60 },
  { name: "bush", x: 40, y: 250 },
  { name: "bush", x: 90, y: 262 },
  { name: "tree-palm", x: 318, y: 282 },
];

/** Boda bodas waiting for fares at the far-left corner, as at any junction. */
const WAITING_BODAS: readonly CastMember[] = [
  [30, TOP - 22, 30],
  // Clear of the block of flats' wall (it stood 0.4 m into it).
  [45, TOP - 22, 35],
].map(([x, y, r], i) => ({
  id: `stage-${i}`,
  look: { boda: true },
  kind: "boda",
  track: [
    { t: 0, x: x!, y: y!, r: r! },
    { t: 1, x: x!, y: y!, r: r! },
  ],
}));

/** The signals drawn half as big again as life, so their lamps read on a phone. */
const SIGNAL_SCALE = 1.5;

/** No lamp lit: the lights are dead. */
const NONE: readonly [] = [];

/**
 * The four signal posts, on the corners' pavements, each head facing the
 * traffic it is for (Kenya keeps left: a primary on your left before the
 * line, a secondary across the junction).
 */
const POSTS: readonly { x: number; y: number; faces: readonly number[] }[] = [
  // Yours, on the near-left corner.
  { x: LEFT - 7, y: BOTTOM + 7, faces: [0] },
  // Across: the arm ahead's primary, and your secondary.
  { x: RIGHT + 7, y: TOP - 4, faces: [Math.PI, 0.25] },
  // From your left (heading right), on the far-left corner.
  { x: LEFT - 7, y: TOP - 4, faces: [-Math.PI / 2] },
  // From your right (heading left), on the near-right corner.
  { x: RIGHT + 7, y: BOTTOM + 7, faces: [Math.PI / 2] },
];

/**
 * The crossroads' own 3D (the dead signals and the streetlight), and
 * anything else of the block's on the same clock.
 */
function Crossroads3D({
  clock,
  tier,
  children,
}: {
  clock: Clock;
  tier: BoardTier;
  children?: React.ReactNode;
}) {
  return (
    <>
      {POSTS.map((p) => (
        <SignalPost
          key={`${p.x}-${p.y}`}
          x={m(p.x)}
          z={m(p.y)}
          y={0.15}
          faces={p.faces}
          lamps={NONE}
          clock={clock}
          tier={tier}
          scale={SIGNAL_SCALE}
        />
      ))}
      <StreetLight
        position={[m(RIGHT + 8), 0.15, m(BOTTOM + 60)]}
        rotation={-Math.PI / 2}
        tier={tier}
      />
      {/* A billboard on a plot behind the far side's houses, well along
          the road from the crossroads, facing the traffic leaving it
          eastward on that side. */}
      <SceneBillboard
        x={m(392)}
        z={m(-6)}
        turn={FACES_TRAFFIC}
        scale={0.5}
        tier={tier}
      />
      {children}
    </>
  );
}

/** The crossroads from your side, turned so your arm comes from the front left. */
const SHOT: Shot = {
  box: { x0: 0, x1: m(W), z0: 0, z1: m(H) },
  tall: 4,
  yaw: YAW,
  pitch: 40,
  trim: 0.14,
};

const LABEL =
  "A crossroads. Every traffic light is dark. Your car comes up the near road toward the junction.";

const LOOKS: Record<LoopActor["kind"], Pick<CastMember, "look" | "kind">> = {
  matatu: { look: { vehicle: "matatu" }, kind: "matatu" },
  boda: { look: { boda: true }, kind: "boda" },
  walker: { look: { person: "woman" }, kind: "walker" },
  lorry: { look: { vehicle: "lorry" }, kind: "lorry" },
  car: { look: { vehicle: "car-silver" }, kind: "car" },
};

// ---- choose: what does everyone do? -------------------------------------------

/*
 * Each outcome is played by the physics (`dead-lights-physics.ts`): going
 * at once ends with someone braking as hard as the tyres allow, or a
 * crash; stopping first lets each pull away in turn, and anyone still
 * crossing is waited for.
 */
function ChooseScene({
  play,
  quiet,
}: {
  play: ScenePlay<Outcome>;
  quiet: boolean;
}) {
  const set = quiet ? "quiet" : "busy";
  // Played live: what happens is said when it does.
  const run = useLiveRun(`${set}:${play.outcome}`, () =>
    choosePlan(set, play.outcome),
  )!;
  const cast = React.useMemo<CastMember[]>(
    () => [
      ...WAITING_BODAS,
      {
        id: "you",
        look: { vehicle: "you" },
        kind: "car",
        track: run.tracks.you!,
        pose: run.poses.you,
      },
      {
        id: "matatu",
        look: { vehicle: "matatu" },
        kind: "matatu",
        track: run.tracks.matatu!,
        pose: run.poses.matatu,
      },
      // The quiet junction's car facing you is parked far up the road:
      // nobody comes the other way.
      ...(quiet
        ? []
        : [
            {
              id: "facing",
              look: { vehicle: "car-silver" as const },
              kind: "car" as const,
              track: run.tracks.facing!,
              pose: run.poses.facing,
            },
          ]),
    ],
    [run, quiet],
  );
  return (
    <SceneStage
      label={LABEL}
      shot={SHOT}
      ground={GROUND_DRAWN}
      cast={cast}
      standing={STANDING}
      run={run}
      playback={{
        key: `${play.outcome}-${play.run}`,
        duration: run.seconds,
        finished: play.finished || !play.outcome,
      }}
      flagSlot={(f) => <SceneFlag delay={f.delay}>{f.text}</SceneFlag>}
      extras={(clock, tier) => <Crossroads3D clock={clock} tier={tier} />}
    />
  );
}

// ---- go: when has everyone stopped? ---------------------------------------------

type GoState = {
  misses: number;
  phase: "waiting" | "wrong" | "done";
  /** A road test's one go was too soon: it stays on screen as it landed. */
  failed?: boolean;
};

const GOOD = goodMoment();

/**
 * The others' loop, played live by the physics to the rules' timetable
 * (`goLoopPlan`): its second loop shown (the clock's zero is the run's
 * `GO_LOOP_FROM`), and the bodas waiting. The physics is a step ahead of
 * the picture, and a loop that starts again is drawn from what it played.
 */
function useGoLoop() {
  const run = useLiveRun("go-loop", goLoopPlan)!;
  return React.useMemo(() => {
    const views = goLoopViews(run);
    const tracks = Object.fromEntries(
      LOOP_IDS_SHOWN.map((id) => [id, views[id].track]),
    ) as Record<LoopId, Track>;
    const others: readonly CastMember[] = [
      ...WAITING_BODAS,
      ...ACTORS.map((a) => ({
        id: a.id,
        ...LOOKS[a.kind],
        track: views[a.id as LoopId].track,
        pose: views[a.id as LoopId].pose,
      })),
    ];
    return { run, tracks, others };
  }, [run]);
}

const LOOP_IDS_SHOWN = ACTORS.map((a) => a.id as LoopId);

/** Your car, waiting at your line. */
const YOU_STILL: CastMember = {
  id: "you",
  look: { vehicle: "you" },
  kind: "car",
  track: [
    { t: 0, x: YOU.x, y: YOU.y, r: -90 },
    { t: 1, x: YOU.x, y: YOU.y, r: -90 },
  ],
};

/** The others the learner can see moving at `t`, as the feedback names them. */
function whoMoves(tracks: Readonly<Record<LoopId, Track>>, t: number) {
  const seen = seenMoving(tracks, t);
  return ACTORS.filter((a) => (seen as readonly string[]).includes(a.id));
}

function names(list: readonly { name: string }[]): string {
  const all = list.map((a, i) => (i === 0 ? a.name : a.name.toLowerCase()));
  if (all.length < 2) return `${all[0] ?? "Someone"} was`;
  return `${all.slice(0, -1).join(", ")} and ${all.at(-1)} were`;
}

/**
 * In the "Why?" sheet: the same junction, stopped, with a slider through
 * its fourteen seconds. Dragging it shows who is still moving at each moment,
 * and so when the rule says go.
 */
function GoMoments() {
  const [t, setT] = React.useState(0);
  const loop = useGoLoop();
  const moving = whoMoves(loop.tracks, t);
  const cast = React.useMemo(() => [...loop.others, YOU_STILL], [loop]);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="m-0 text-[14px] font-bold text-ink">
        Drag through the moment. When has everyone stopped?
      </p>
      <SceneStage
        label="The same junction, stopped at the moment the slider shows."
        shot={SHOT}
        ground={GROUND_DRAWN}
        cast={cast}
        standing={STANDING}
        run={loop.run}
        runOffset={-GO_LOOP_FROM}
        runKey="moments"
        playback={{
          key: "moments",
          duration: PERIOD,
          loop: true,
          paused: true,
          startAt: t,
        }}
        extras={(clock, tier) => <Crossroads3D clock={clock} tier={tier} />}
      />
      <Slider
        min={0}
        max={PERIOD - 0.1}
        step={0.1}
        value={[t]}
        thumbLabel="The moment, in seconds"
        valueText={(v) => `${v.toFixed(1)} seconds in`}
        onValueChange={([v]) => {
          if (v !== undefined) setT(v);
        }}
      />
      <p
        aria-live="polite"
        className={cn(
          "m-0 rounded-soft px-3 py-2 text-[15px] leading-snug font-semibold",
          moving.length === 0
            ? "bg-success-soft text-success-strong"
            : "bg-danger-soft text-danger-strong",
        )}
      >
        {moving.length === 0
          ? "Everyone has stopped, and nobody is crossing: now you go."
          : `${names(moving)} still moving: wait.`}
      </p>
    </div>
  );
}

function GoTask({
  why,
  children,
}: {
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [s, setS] = React.useState<GoState>(
    () =>
      (block.savedState as GoState | undefined) ?? {
        misses: 0,
        phase: "waiting",
      },
  );
  const [run, setRun] = React.useState(0);
  // Who was still moving at the press that was too soon.
  const [caught, setCaught] = React.useState("");
  // True from the press on: an answer found already given shows its end.
  const [pressed, setPressed] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  // What the picture plays: a road test's miss stays a miss.
  const shown = s.failed ? "wrong" : s.phase;
  const over = !s.failed && (s.phase === "done" || block.settled);
  const sheet = React.useMemo(() => whyWith(why, <GoMoments />), [why]);

  // The others only start once the picture is final (the stage's clock
  // stands until then), and from the start.
  const [settled, setSettled] = React.useState(false);
  const loopNow = React.useRef<() => number>(() => 0);
  const onClock = React.useCallback((now: () => number) => {
    loopNow.current = now;
  }, []);
  const onReady = React.useCallback(() => setSettled(true), []);
  const loop = useGoLoop();
  const move = over ? "done" : shown;
  const mine = useLiveRun(move, () => yourMovePlan(move))!;
  // Your own move plays on its own clock: the others' loop stands while
  // you lurch over the line, or once you are away.
  const you = useSceneClock({
    duration: mine.seconds,
    run: `${run}-${shown}-${over}`,
    finished: shown === "waiting" || (over && !pressed),
    ready: settled,
  });

  const go = React.useCallback(() => {
    if (!settled) return;
    // Judged at the moment drawn (the loop's own animation), with a
    // reaction time's grace (`reaction.ts`).
    const now = loopNow.current();
    const judged = judgedAt(
      now,
      (at) => seenMoving(loop.tracks, at).length === 0,
    );
    const moving = judged.good ? [] : whoMoves(loop.tracks, now);
    setPressed(true);
    if (moving.length === 0) {
      cue(sound, "correct");
      const next = { ...s, phase: "done" as const };
      setS(next);
      save(next);
      complete(
        {
          score: trueFalseScore(s.misses),
          tries: s.misses + 1,
          revealed: false,
        },
        {
          tone: "right",
          title: "Now it's yours.",
          message:
            "Everyone else had stopped, so you knew the junction was safe.",
          why: block.test ? undefined : sheet,
        },
      );
      return;
    }
    cue(sound, "wrong");
    setCaught(names(moving));
    if (block.test) {
      // A road test: one go, then on.
      const next = {
        misses: s.misses + 1,
        phase: "done" as const,
        failed: true,
      };
      setS(next);
      save(next);
      complete(
        { score: 0, tries: 1, revealed: false },
        {
          tone: "wrong",
          title: "Not this time.",
          message: `${names(moving)} still moving. Go only when everyone else has stopped.`,
        },
      );
      return;
    }
    const next = { misses: s.misses + 1, phase: "wrong" as const };
    setS(next);
    save(next);
  }, [s, sound, save, complete, sheet, settled, block.test, loop]);
  // The footer's button is set once per phase; it always presses with the
  // latest picture (a stage that settled after the footer was set).
  const goLatest = React.useRef(go);
  React.useLayoutEffect(() => {
    goLatest.current = go;
  });

  React.useEffect(() => {
    if (!active || result) return;
    if (s.phase === "waiting") {
      setFooter({
        tone: "neutral",
        message: "Watch everyone at the junction.",
        primary: { label: "Go", onClick: () => goLatest.current() },
      });
    } else if (s.phase === "wrong") {
      setFooter({
        tone: "wrong",
        title: "Not yet.",
        message: `${caught || "Someone was"} still moving. Go only when everyone else has stopped.`,
        // No Why? here: its scrubber shows the answer. It comes once
        // the task is done.
        primary: {
          label: "Try again",
          onClick: () => {
            setS({ ...s, phase: "waiting" });
            setRun((r) => r + 1);
          },
        },
        secondary:
          s.misses >= 2
            ? {
                label: "Show me",
                onClick: () => {
                  const next = { ...s, phase: "done" as const };
                  setS(next);
                  save(next);
                  complete(
                    { score: 0, tries: s.misses, revealed: true },
                    {
                      tone: "neutral",
                      title: "Here it is.",
                      message:
                        "The lorry and the car facing you have both stopped, and nobody is crossing. Now you go.",
                      why: sheet,
                    },
                  );
                },
              }
            : undefined,
      });
    }
    // `go` changes with the state every render; the footer only needs to
    // follow the phase.
  }, [active, result, s, caught, setFooter, save, complete, sheet]);

  return (
    <div className="flex flex-col gap-4">
      <SceneStage
        cue={
          active && !result && s.phase === "waiting"
            ? { text: "Tap Go when everyone has stopped", point: "down" }
            : null
        }
        label={LABEL}
        shot={SHOT}
        ground={GROUND_DRAWN}
        cast={loop.others}
        standing={STANDING}
        run={loop.run}
        runOffset={-GO_LOOP_FROM}
        runKey="go-loop"
        playback={{
          key: `${run}-${over}`,
          duration: PERIOD,
          loop: true,
          paused: over || shown !== "waiting" || !active,
          startAt: over ? GOOD : 0,
        }}
        onClock={onClock}
        onReady={onReady}
        extras={(clock, tier) => (
          <Crossroads3D clock={clock} tier={tier}>
            {/* Your own move: its own run, live on its own clock. */}
            <ClockDriver clock={you} />
            <LiveSim
              key={`${run}-${shown}-${over}:${you.replays}`}
              run={mine}
              clock={you}
            />
            <Vehicle
              name="you"
              kind="car"
              track={mine.tracks.you!}
              pose={mine.poses.you}
              clock={you}
              tier={tier}
            />
          </Crossroads3D>
        )}
        overlay={() =>
          shown === "wrong" && !over ? (
            <SceneFlag key={s.misses}>Too soon</SceneFlag>
          ) : null
        }
      />
      <Prompt>{promptOf(children, [])}</Prompt>
    </div>
  );
}
