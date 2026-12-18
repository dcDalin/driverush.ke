/**
 * A two-way country road in 3D on the scenes' stage
 * (`world3d/scene-stage.tsx`), with a slow lorry ahead of you (lesson 1.4),
 * a custom block. The yellow line down the middle says whether you may pass
 * (handbook, p. 10): continuous, stick to your side; broken, you may
 * overtake if the road is clear. Kenya drives on the left, so heading right
 * your lane is the upper one and oncoming traffic uses the lower.
 *
 * - `mode="choose"` (the default): a question with `<Option outcome>`s
 *   (`overtake`, `wait`), played out right or wrong. `line` is the centre
 *   line here; `oncoming` puts a matatu on its way. `predict` makes it a
 *   guess.
 * - `mode="pass"`: the road goes by, the line changes and traffic comes.
 *   Press Overtake when the line and the road both let you
 *   (`app/lib/lesson/overtake.ts`).
 */
import "./scenes.css";

import { useFrame } from "@react-three/fiber";
import { Slider } from "@workspace/ui/components/ui/slider";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import type * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import {
  CAR,
  goodMoment,
  judgePass,
  LINE_STRIP,
  LORRY,
  ONCOMING,
  ONCOMING_SPEED,
  ONCOMING_STRIP,
  PASS_SECONDS,
  passFault,
  PERIOD,
  ROAD_SPEED,
  VIEW,
} from "~/lib/lesson/overtake";
import { overtakePlan } from "~/lib/lesson/overtake-physics";
import { ROAD_LINES, type RoadLine } from "~/lib/lesson/road-lines";
import { trueFalseScore } from "~/lib/lesson/score";
import { KIND, METRE } from "~/lib/lesson/sim/drive";
import type { LiveRun } from "~/lib/lesson/sim/live-run";
import type { Key, Track } from "~/lib/lesson/sim/track";

import { Prompt, promptOf } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { whyWith } from "../why";
import { type Clock, Vehicle } from "../world3d/actors";
import type { Shot } from "../world3d/camera";
import type { CastMember } from "../world3d/cast";
import {
  bodaStage,
  chooseGround,
  FollowCamera,
  H,
  passGround,
  ROAD,
  roadside,
  RoadsideBillboards,
} from "../world3d/overtake-world";
import { SceneFlag } from "../world3d/scene-flag";
import { SceneStage } from "../world3d/scene-stage";
import { useLiveRun } from "../world3d/use-run";
import { ClockDriver, useSceneClock } from "../world3d/use-scene-clock";
import { SceneChoice, type ScenePlay } from "./scene-choice";

type Outcome = "overtake" | "wait";

export function OvertakeScene({
  mode = "choose",
  line = "yellow-continuous",
  oncoming,
  predict,
  why,
  children,
}: {
  id: string;
  mode?: "choose" | "pass";
  /** The line down the middle, in a choose scene. */
  line?: Extract<RoadLine, `yellow-${string}`>;
  /** A matatu is on its way towards you. */
  oncoming?: boolean;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  if (mode === "pass") return <PassTask why={why}>{children}</PassTask>;
  return (
    <SceneChoice<Outcome>
      predict={predict}
      why={why}
      scene={(play) => (
        <ChooseScene play={play} line={line} oncoming={Boolean(oncoming)} />
      )}
    >
      {children}
    </SceneChoice>
  );
}

// ---- the picture ------------------------------------------------------------

/** The lazy loader waits on nothing: the 3D stage loads its own models. */
export const PICTURES: readonly string[] = [];

const MINE = 57;
const THEIRS = 103;
const CAR_X = (CAR.rear + CAR.front) / 2;
const LORRY_X = (LORRY.rear + LORRY.front) / 2;

/**
 * The view rides with the lorry, looking up the road's side, turned only a
 * little: what the 2D picture showed (the road end to end, `VIEW` wide),
 * and hardly more, since an oncoming vehicle is judged from the moment it
 * is in that view. Nothing of the ends is cut on a phone.
 */
const SHOT: Shot = {
  box: {
    x0: -2 / METRE,
    x1: (VIEW + 2) / METRE,
    // From the dukas' fronts on the far side to the near verge.
    z0: -40 / METRE,
    z1: (H - 10) / METRE,
  },
  tall: 3,
  yaw: -8,
  pitch: 34,
  trim: 0,
};

/** Where the world is, `t` seconds in, for a point the picture shows at x. */
const world = (x: number, t: number) => x + ROAD_SPEED * t;

/** Going along with the lorry for `seconds`: at x in the picture all along. */
function cruise(x: number, y: number, r: number, seconds: number): Track {
  return [
    { t: 0, x, y, r },
    { t: seconds, x: world(x, seconds), y, r },
  ];
}

const car = (
  id: string,
  vehicle: "you" | "lorry" | "matatu",
  track: Track,
  pose?: readonly number[],
): CastMember => ({
  id,
  look: { vehicle },
  kind: vehicle === "you" ? "car" : vehicle,
  track,
  pose,
});

/**
 * The pass task's pass: out round the lorry and back in, starting at `t0`,
 * in the judge's `PASS_SECONDS` (`overtake.ts`). Drawn, not driven: no car
 * passes a lorry that fast from behind it, and the picture must show the
 * pass the judge counted.
 */
function pass(t0: number): Key[] {
  return [
    { t: t0, x: CAR_X, y: MINE, r: 0, ease: "ease-in" },
    { t: t0 + 0.3, x: CAR_X + 18, y: ROAD.middle, r: 26 },
    { t: t0 + 0.6, x: CAR_X + 42, y: THEIRS, r: 0 },
    { t: t0 + PASS_SECONDS - 0.3, x: LORRY.front + 24, y: THEIRS, r: 0 },
    // Back in, settling to the lorry's pace ahead of it (a stretch's ease
    // is its first key's).
    {
      t: t0 + PASS_SECONDS,
      x: LORRY.front + 44,
      y: ROAD.middle,
      r: -26,
      ease: "ease-out",
    },
    { t: t0 + PASS_SECONDS + 0.3, x: LORRY.front + 64, y: MINE, r: 0 },
  ];
}

const here: Key = { t: 0, x: CAR_X, y: MINE, r: 0 };
const hold = (key: Key, t: number): Key => ({ ...key, t, ease: undefined });

// ---- choose: do you pass? ------------------------------------------------------

/** The question's roadside repeats this often (units): 3.9 s at the road's speed. */
const STRIP = 312;
const CRUISE_SECONDS = STRIP / ROAD_SPEED;
const CHOOSE_SIDE = roadside(STRIP, -700, 2000);
const CHOOSE_BODAS = bodaStage(STRIP, -700, 2000);
const GROUNDS = { broken: chooseGround(true), solid: chooseGround(false) };

/** While you decide: everyone going along together, the roadside going by. */
function deciding(): CastMember[] {
  return [
    car("lorry", "lorry", cruise(LORRY_X, MINE, 0, CRUISE_SECONDS)),
    car("you", "you", cruise(CAR_X, MINE, 0, CRUISE_SECONDS)),
  ];
}

/** The answer as the physics plays it, live, on the road that stands. */
function played(run: LiveRun, oncoming: boolean): CastMember[] {
  return [
    car("lorry", "lorry", run.tracks.lorry!, run.poses.lorry),
    // With no traffic the matatu is nowhere near (it stays out of the picture).
    ...(oncoming
      ? [car("matatu", "matatu", run.tracks.matatu!, run.poses.matatu)]
      : []),
    car("you", "you", run.tracks.you!, run.poses.you),
  ];
}

function ChooseScene({
  play,
  line,
  oncoming,
}: {
  play: ScenePlay<Outcome>;
  line: RoadLine;
  oncoming: boolean;
}) {
  const broken = ROAD_LINES[line].broken;
  // Played live by the physics (`overtake-physics.ts`): a real lane
  // change, and a matatu that brakes for you; the flag says what happened
  // when it does.
  const run = useLiveRun(`${play.outcome}:${broken}:${oncoming}`, () =>
    play.outcome ? overtakePlan(play.outcome, { broken, oncoming }) : null,
  );
  const cast = React.useMemo(
    () => [...CHOOSE_BODAS, ...(run ? played(run, oncoming) : deciding())],
    [run, oncoming],
  );
  return (
    <SceneStage
      label={`A two-way road. Your car follows a slow lorry. The line down the middle is ${broken ? "broken" : "continuous"} yellow.`}
      shot={SHOT}
      ground={broken ? GROUNDS.broken : GROUNDS.solid}
      cast={cast}
      standing={CHOOSE_SIDE}
      run={run}
      playback={
        run
          ? {
              key: `${play.outcome}-${play.run}`,
              duration: run.seconds,
              finished: play.finished,
            }
          : {
              key: `deciding-${play.run}`,
              duration: CRUISE_SECONDS,
              loop: true,
              // The roadside repeats every strip: round and round, no cut.
              seamless: true,
            }
      }
      flagSlot={(f) => <SceneFlag delay={f.delay}>{f.text}</SceneFlag>}
      extras={(clock) => <FollowCamera shot={SHOT} clock={clock} />}
    />
  );
}

// ---- pass: when do the line and the road both let you? ---------------------------

type Fault = NonNullable<ReturnType<typeof passFault>>;
type PassState = {
  misses: number;
  phase: "waiting" | "wrong" | "done";
  fault?: Fault;
  /** A road test's one go was wrong: it stays on screen as it landed. */
  failed?: boolean;
};

const SAID: Record<Fault, { flag: string; message: string }> = {
  line: {
    flag: "Continuous line",
    message:
      "The line beside you was continuous: stick to your side, however empty the road looks.",
  },
  traffic: {
    flag: "Oncoming traffic",
    message:
      "The line was broken, but something was coming. A broken line lets you pass only when the road is clear.",
  },
  ends: {
    flag: "The line is ending",
    message:
      "The broken line was about to turn continuous. You have to be back on your side before it does.",
  },
};

const GOOD = goodMoment();

const PASS_TRACK: Track = pass(0);
const PASS_LENGTH = PASS_SECONDS + 0.3;
/**
 * A wrong press, with the road held still to show it: the car noses out
 * toward the line as a car can (forward as it swings, never sideways),
 * and the brakes stop it there.
 */
const LURCH: Track = [
  { ...here, ease: "ease-in" },
  { t: 0.22, x: CAR_X + 10, y: MINE + 1.5, r: 9, ease: "ease-out" },
  { t: 0.55, x: CAR_X + 22, y: MINE + 7, r: 24 },
  { t: PASS_LENGTH, x: CAR_X + 22, y: MINE + 7, r: 24 },
];
const STILL: Track = [here, hold(here, PASS_LENGTH)];

const PASS_GROUND = passGround(LINE_STRIP);
const PASS_SIDE = roadside(LINE_STRIP, -600, LINE_STRIP + VIEW + 900);
const PASS_BODAS = bodaStage(LINE_STRIP, -600, LINE_STRIP + VIEW + 900);

const ONCOMING_LOOK = { car: "car-silver", matatu: "matatu" } as const;

/**
 * An oncoming vehicle stays out of sight until its front is this far into
 * the picture (units): just past the edge of what is judged
 * (`roadClear`, `VIEW + 30`), so nothing the judge leaves out is seen
 * coming from the far distance.
 */
const SIGHT = VIEW + 60;

/**
 * The oncoming lane's traffic along its strip, twice over for the loop:
 * each front where the judge has it (`oncomingXs`), on the road that
 * stands (it closes at `ONCOMING_SPEED` in the picture).
 */
const ONCOMING_CAST: readonly CastMember[] = [0, ONCOMING_STRIP].flatMap(
  (offset) =>
    ONCOMING.flatMap((v): CastMember[] => {
      const front = VIEW + v.at + offset;
      const half = (KIND[v.kind].length * METRE) / 2;
      const seen = (front - SIGHT) / ONCOMING_SPEED;
      if (seen >= PERIOD) return [];
      const at = (t: number): Key => ({
        t,
        x: world(front + half - ONCOMING_SPEED * t, t),
        y: THEIRS,
        r: 180,
      });
      const track: Key[] =
        seen > 0
          ? [{ ...at(0), o: 0 }, { ...at(seen), o: 1 }, at(PERIOD)]
          : [at(0), at(PERIOD)];
      return [
        {
          id: `oncoming-${offset}-${v.at}`,
          ...(v.kind === "boda"
            ? { look: { boda: true as const }, kind: "boda" as const }
            : {
                look: { vehicle: ONCOMING_LOOK[v.kind] },
                kind: v.kind,
              }),
          track,
        },
      ];
    }),
);

/** The lorry, going along with the loop. */
const LORRY_LOOP = car("lorry", "lorry", cruise(LORRY_X, MINE, 0, PERIOD));
/** Your car, tucked in behind it. */
const YOU_LOOP = car("you", "you", cruise(CAR_X, MINE, 0, PERIOD));

const PASS_CAST: readonly CastMember[] = [
  ...PASS_BODAS,
  LORRY_LOOP,
  ...ONCOMING_CAST,
];

/** Your pass is drawn going along with the lorry: it turns as it truly goes. */
const CARRIED = { x: ROAD_SPEED, y: 0 } as const;

/**
 * Your car on its own clock (a lurch, a pass), drawn in the picture's
 * terms where the loop's clock has stopped the road: it moves on from
 * there as the picture had it move.
 */
function YourMove({
  track,
  clock,
  loop,
  tier,
  carried,
}: {
  track: Track;
  clock: Clock;
  loop: Clock;
  tier: BoardTier;
  /** The road is going by (not held on a wrong press). */
  carried: boolean;
}) {
  const ref = React.useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) {
      ref.current.position.x = (ROAD_SPEED * loop.now()) / METRE;
    }
  });
  return (
    <group ref={ref}>
      <Vehicle
        name="you"
        kind="car"
        track={track}
        clock={clock}
        tier={tier}
        carried={carried ? CARRIED : undefined}
      />
    </group>
  );
}

const MOMENT: Record<Fault, string> = {
  line: "The line beside you is continuous: stay on your side.",
  traffic: "The line is broken, but traffic is coming: stay.",
  ends: "The broken line is about to end: there is no room to get back. Stay.",
};

/**
 * In the "Why?" sheet: the same road, stopped, with a slider through its
 * fifteen seconds. Dragging it shows what the line and the road say at each
 * moment, and so when both let you pass.
 */
function PassMoments() {
  const [t, setT] = React.useState(0);
  const fault = passFault(t);
  const cast = React.useMemo(() => [...PASS_CAST, YOU_LOOP], []);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="m-0 text-[14px] font-bold text-ink">
        Drag along the road. When do the line and the road both let you?
      </p>
      <SceneStage
        label="The same road, stopped at the moment the slider shows."
        shot={SHOT}
        ground={PASS_GROUND}
        cast={cast}
        standing={PASS_SIDE}
        playback={{
          key: "moments",
          duration: PERIOD,
          loop: true,
          paused: true,
          startAt: t,
        }}
        extras={(clock) => <FollowCamera shot={SHOT} clock={clock} />}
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
          fault === null
            ? "bg-success-soft text-success-strong"
            : "bg-danger-soft text-danger-strong",
        )}
      >
        {fault === null
          ? "The line is broken and the road is clear: now you may pass."
          : MOMENT[fault]}
      </p>
    </div>
  );
}

function PassTask({
  why,
  children,
}: {
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [s, setS] = React.useState<PassState>(
    () =>
      (block.savedState as PassState | undefined) ?? {
        misses: 0,
        phase: "waiting",
      },
  );
  const [run, setRun] = React.useState(0);
  // The road only starts going by once the picture is on screen (the
  // stage's clock stands until then).
  const [settled, setSettled] = React.useState(false);
  const onReady = React.useCallback(() => setSettled(true), []);
  const loopNow = React.useRef<() => number>(() => 0);
  const onClock = React.useCallback((now: () => number) => {
    loopNow.current = now;
  }, []);
  // Show me: the loop jumps to a good moment and the pass plays.
  const [shown, setShown] = React.useState(false);
  const [pressed, setPressed] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  // What the picture plays: a road test's miss stays a miss.
  const phase = s.failed ? "wrong" : s.phase;
  const over = block.settled && !s.failed;
  const sheet = React.useMemo(() => whyWith(why, <PassMoments />), [why]);

  const done = phase === "done" || over;
  // Your car's own move plays on its own clock, while the road stands.
  const yours = done ? PASS_TRACK : phase === "wrong" ? LURCH : STILL;
  const you = useSceneClock({
    duration: PASS_LENGTH,
    run: `${run}-${phase}-${over}`,
    finished: !pressed || phase === "waiting",
    ready: settled,
  });
  const cast = React.useMemo(
    () => (phase === "waiting" && !over ? [...PASS_CAST, YOU_LOOP] : PASS_CAST),
    [phase, over],
  );

  const press = () => {
    if (!settled) return;
    // Judged at the moment drawn (the strips' own animation), with a
    // reaction time's grace (`reaction.ts`).
    const { fault } = judgePass(loopNow.current());
    setPressed(true);
    if (fault === null) {
      cue(sound, "correct");
      const next: PassState = { misses: s.misses, phase: "done" };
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
          title: "Clean pass.",
          message:
            "The line was broken, the road was clear, and you were back on your side in time.",
          why: block.test ? undefined : sheet,
        },
      );
      return;
    }
    cue(sound, "wrong");
    if (block.test) {
      // A road test: one go, then on.
      const next: PassState = {
        misses: s.misses + 1,
        phase: "done",
        fault,
        failed: true,
      };
      setS(next);
      save(next);
      complete(
        { score: 0, tries: 1, revealed: false },
        {
          tone: "wrong",
          title: "Not this time.",
          message: SAID[fault].message,
        },
      );
      return;
    }
    const next: PassState = { misses: s.misses + 1, phase: "wrong", fault };
    setS(next);
    save(next);
  };
  // The footer's button is set once per phase; it always presses with the
  // latest picture (a stage that settled after the footer was set).
  const pressLatest = React.useRef(press);
  React.useLayoutEffect(() => {
    pressLatest.current = press;
  });

  React.useEffect(() => {
    if (!active || result) return;
    if (s.phase === "waiting") {
      setFooter({
        tone: "neutral",
        message: "Watch the line beside you, and the road ahead.",
        primary: { label: "Overtake", onClick: () => pressLatest.current() },
      });
    } else if (s.phase === "wrong") {
      setFooter({
        tone: "wrong",
        title: "Not there.",
        message: SAID[s.fault ?? "line"].message,
        // No Why? here: its scrubber shows the answer. It comes once
        // the task is done.
        primary: {
          label: "Try again",
          onClick: () => {
            setS({ misses: s.misses, phase: "waiting" });
            setRun((r) => r + 1);
          },
        },
        secondary:
          s.misses >= 2
            ? {
                label: "Show me",
                onClick: () => {
                  const next: PassState = { misses: s.misses, phase: "done" };
                  setShown(true);
                  setS(next);
                  save(next);
                  complete(
                    { score: 0, tries: s.misses, revealed: true },
                    {
                      tone: "neutral",
                      title: "Here it is.",
                      message:
                        "Let the first broken stretch go: traffic is coming. On the second the road is clear, so that is the one.",
                      why: sheet,
                    },
                  );
                },
              }
            : undefined,
      });
    }
    // `press` reads the stage's clock through a ref; the footer only needs
    // to follow the phase.
  }, [active, result, s, setFooter, save, complete, sheet]);

  return (
    <div className="flex flex-col gap-4">
      <SceneStage
        cue={
          active && !result && s.phase === "waiting"
            ? { text: "Tap Overtake when it is safe and legal", point: "down" }
            : null
        }
        label="A two-way road. Your car follows a slow lorry while the yellow line down the middle changes between continuous and broken, and traffic comes the other way."
        shot={SHOT}
        ground={PASS_GROUND}
        cast={cast}
        standing={PASS_SIDE}
        playback={{
          key: `${run}-${over}-${shown}`,
          duration: PERIOD,
          loop: true,
          // The road repeats every strip: round and round with no seam,
          // and on past a clean pass (your car ahead of the lorry now),
          // never a frozen picture. Only a wrong press holds, to show it.
          seamless: true,
          paused: (phase === "wrong" && !over) || (!active && !done),
          startAt: over ? GOOD + PASS_LENGTH : shown ? GOOD : 0,
        }}
        onClock={onClock}
        onReady={onReady}
        extras={(clock, tier) => (
          <>
            <FollowCamera shot={SHOT} clock={clock} />
            <RoadsideBillboards
              every={LINE_STRIP}
              // Between two trees past the trading centre (`stretch`).
              at={752}
              from={-600}
              to={LINE_STRIP + VIEW + 900}
              tier={tier}
            />
            {phase === "waiting" && !over ? null : (
              <YourMove
                track={yours}
                clock={you}
                loop={clock}
                tier={tier}
                carried={phase !== "wrong"}
              />
            )}
            {/* Your own move's clock, ticked by the canvas's frames. */}
            <ClockDriver clock={you} />
          </>
        )}
        overlay={() =>
          phase === "wrong" && !over ? (
            <SceneFlag key={s.misses}>{SAID[s.fault ?? "line"].flag}</SceneFlag>
          ) : null
        }
      />
      <Prompt>{promptOf(children, [])}</Prompt>
    </div>
  );
}
