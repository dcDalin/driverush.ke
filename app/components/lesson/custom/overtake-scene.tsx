/**
 * A two-way country road on the scenes' stage (`iso-stage.tsx`), with a
 * slow lorry ahead of you (lesson 1.4), a custom block. The yellow line down the middle says whether you may pass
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

import * as React from "react";

import { Slider } from "~/components/ui/slider";
import { camera } from "~/lib/lesson/iso";
import {
  BROKEN,
  CAR,
  goodMoment,
  judgePass,
  LINE_STRIP,
  LORRY,
  ONCOMING,
  ONCOMING_STRIP,
  PASS_SECONDS,
  passFault,
  PERIOD,
  VIEW,
} from "~/lib/lesson/overtake";
import { overtakeRun } from "~/lib/lesson/overtake-physics";
import { ROAD_LINES, type RoadLine } from "~/lib/lesson/road-lines";
import { trueFalseScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { Prompt, promptOf } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { whyWith } from "../why";
import type { IsoName } from "./iso-sprites.gen";
import {
  Boda,
  IsoStage,
  type IsoVehicle,
  picturesOf,
  StageClip,
  Thing,
  Vehicle,
} from "./iso-stage";
import { SceneChoice, type ScenePlay } from "./scene-choice";
import { GRASS, LENGTH, SceneFlag, TAR, WHITE, YELLOW } from "./street-art";
import { headingsOf, type Key, type Track, useTracks } from "./use-tracks";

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

const H = 150;
const ROAD = { top: 35, bottom: 125, middle: 80 } as const;
const MINE = 57;
const THEIRS = 103;
const CAR_X = (CAR.rear + CAR.front) / 2;
const LORRY_X = (LORRY.rear + LORRY.front) / 2;

/**
 * The camera looks straight up the road's side (no turn), as the other
 * long strips do (`traffic-lights.tsx`): the road then runs across the
 * whole frame, and on a phone it fills the width instead of lying corner
 * to corner with empty tips.
 */
const YAW = 0;

/**
 * The part of the picture shown: the road end to end, headroom for the
 * far verge's trees, and the slab's front edge below the near verge.
 */
const CROP = (() => {
  const cam = camera(YAW);
  const [, far] = cam.project(0, 0);
  const [, near] = cam.project(0, H);
  const top = far - 64 * cam.rise;
  return { x: -2, y: top, w: VIEW + 4, h: near + 14 - top };
})();

/** Every way the physics turns one of them, in every choice. */
function runHeadings(id: "you" | "lorry" | "matatu"): number[] {
  const plays = ["overtake", "wait", null] as const;
  return plays.flatMap((outcome) =>
    [true, false].flatMap((broken) =>
      [true, false].flatMap((oncoming) =>
        headingsOf(overtakeRun(outcome, { broken, oncoming }).tracks[id]),
      ),
    ),
  );
}

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  you: [...runHeadings("you"), 0, 26, -26, 22],
  lorry: runHeadings("lorry"),
  matatu: runHeadings("matatu"),
  "car-silver": [180],
  "tree-large": undefined,
  "tree-small": undefined,
  "tree-round": undefined,
  "tree-palm": undefined,
  bush: undefined,
});

/** What grows along the verge, in turn. */
const VERGE: readonly IsoName[] = [
  "tree-large",
  "bush",
  "tree-round",
  "tree-small",
  "bush",
  "tree-palm",
  "bush",
];

/**
 * The verge going by: one side of the road (`far`, behind the traffic, or
 * near, in front of it), a thing every `every` units from `from` to `to`.
 */
function Verge({
  side,
  from,
  to,
  every,
  loop,
}: {
  side: "far" | "near";
  from: number;
  to: number;
  every: number;
  /** The strip's length: the verge repeats after it, so the loop never jumps. */
  loop: number;
}) {
  const things: React.ReactNode[] = [];
  const count = Math.round(loop / every);
  for (let i = 0, x = from; x < to; i += 1, x += every) {
    const k = i % count;
    // The near verge is low (bushes only): anything tall there stands in
    // front of the oncoming lane, the centre line and its arrows.
    const name =
      side === "far" ? (VERGE[(k * 3) % VERGE.length] ?? "bush") : "bush";
    const y =
      side === "far" ? (k % 2 === 0 ? 18 : 10) : k % 2 === 0 ? 140 : 146;
    const size = side === "far" ? 0.85 : k % 2 === 0 ? 0.8 : 0.65;
    things.push(<Thing key={i} name={name} x={x} y={y} size={size} />);
  }
  return <>{things}</>;
}

/** The road's stage: grass, tar, white edge lines; `children` on the road, clipped to the slab. */
function Frame({
  label,
  far,
  near,
  onSettled,
  children,
}: {
  label: string;
  /** The picture is final (3D up, or not coming): a timing task may start. */
  onSettled?: (settled: boolean) => void;
  /** The verge behind the road (scrolling, perhaps). */
  far?: React.ReactNode;
  /** The verge in front of the road. */
  near?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <IsoStage
      width={VIEW}
      height={H}
      yaw={YAW}
      crop={CROP}
      label={label}
      onSettled={onSettled}
    >
      <rect width={VIEW} height={H} fill={GRASS} />
      <rect
        y={ROAD.top}
        width={VIEW}
        height={ROAD.bottom - ROAD.top}
        fill={TAR}
      />
      <g stroke={WHITE} strokeWidth="1.6" opacity="0.85">
        <line x1="0" y1={ROAD.top + 4} x2={VIEW} y2={ROAD.top + 4} />
        <line x1="0" y1={ROAD.bottom - 4} x2={VIEW} y2={ROAD.bottom - 4} />
      </g>
      {/* Each cut to the slab: what grows on the verge stands taller than
          a car, and a car parked off the end must not show above it. */}
      <StageClip width={VIEW} height={H} tall={56}>
        {far}
      </StageClip>
      <StageClip width={VIEW} height={H} tall={20}>
        {children}
      </StageClip>
      <StageClip width={VIEW} height={H} tall={56}>
        {near}
      </StageClip>
    </IsoStage>
  );
}

/** The frame a scene sits in, on the table its slab stands on. */
function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
      {children}
    </div>
  );
}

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
    { t: t0 + PASS_SECONDS, x: LORRY.front + 44, y: ROAD.middle, r: -26 },
    {
      t: t0 + PASS_SECONDS + 0.3,
      x: LORRY.front + 64,
      y: MINE,
      r: 0,
      ease: "ease-out",
    },
  ];
}

const here: Key = { t: 0, x: CAR_X, y: MINE, r: 0 };
const hold = (key: Key, t: number): Key => ({ ...key, t, ease: undefined });

// ---- choose: do you pass? ------------------------------------------------------

const STRIP = 312;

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
  // Played by the physics (`overtake-physics.ts`): a real lane change, and
  // a matatu that brakes for you; the flag says what happened.
  const run = overtakeRun(play.outcome, { broken, oncoming });
  const move = useTracks(run.tracks, {
    duration: run.seconds,
    run: `${play.outcome}-${play.run}`,
    finished: play.finished || !play.outcome,
  });
  const flag = run.flag
    ? { text: run.flag.text, at: Math.round(run.flag.at * 1000) }
    : null;
  const scroll = {
    "--scene-strip": STRIP,
    "--scene-period": "3.9s",
  } as React.CSSProperties;
  return (
    <Table>
      <Frame
        label={`A two-way road. Your car follows a slow lorry. The line down the middle is ${broken ? "broken" : "continuous"} yellow.`}
        far={
          <g className="scene-scroll" style={scroll}>
            <line
              x1="0"
              y1={ROAD.middle}
              x2={VIEW + STRIP}
              y2={ROAD.middle}
              stroke={YELLOW}
              strokeWidth="3"
              strokeDasharray={broken ? "14 10" : undefined}
            />
            <Verge
              side="far"
              from={30}
              to={VIEW + STRIP + 40}
              every={78}
              loop={STRIP}
            />
          </g>
        }
        near={
          <g className="scene-scroll" style={scroll}>
            <Verge
              side="near"
              from={68}
              to={VIEW + STRIP + 40}
              every={78}
              loop={STRIP}
            />
          </g>
        }
      >
        <g ref={move.bind("lorry")} style={move.rest("lorry")}>
          <Vehicle name="lorry" {...move.facing("lorry")} />
        </g>
        <g ref={move.bind("matatu")} style={move.rest("matatu")}>
          <Vehicle name="matatu" {...move.facing("matatu")} />
        </g>
        {/* Your car last: from where the camera stands it is the nearest. */}
        <g ref={move.bind("you")} style={move.rest("you")}>
          <Vehicle name="you" {...move.facing("you")} />
        </g>
      </Frame>
      {flag ? (
        <SceneFlag key={play.run} delay={play.finished ? 0 : flag.at}>
          {flag.text}
        </SceneFlag>
      ) : null}
    </Table>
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

const STRIPS: Record<"line" | "near" | "oncoming", Track> = {
  line: [
    { t: 0, x: 0, y: 0 },
    { t: PERIOD, x: -LINE_STRIP, y: 0 },
  ],
  // The near verge goes by with the line, drawn in front of the traffic.
  near: [
    { t: 0, x: 0, y: 0 },
    { t: PERIOD, x: -LINE_STRIP, y: 0 },
  ],
  oncoming: [
    { t: 0, x: 0, y: 0 },
    { t: PERIOD, x: -ONCOMING_STRIP, y: 0 },
  ],
};

const PASS_TRACK: Track = pass(0);
const PASS_LENGTH = PASS_SECONDS + 0.3;
const LURCH: Track = [
  { ...here, ease: "ease-out" },
  { t: 0.25, x: CAR_X + 12, y: MINE + 16, r: 22 },
  { t: PASS_LENGTH, x: CAR_X + 12, y: MINE + 16, r: 22 },
];
const STILL: Track = [here, hold(here, PASS_LENGTH)];

/** The centre line along its strip, twice over so the loop never shows an end. */
function CentreLine() {
  const cuts = [0, ...BROKEN.flatMap((b) => [b.from, b.to]), LINE_STRIP];
  return (
    <g>
      {/* Before each broken stretch ends, arrows in your lane bend back to
          your side, as painted on the road: the line is about to turn
          continuous, so a pass must be over by then. */}
      <g
        stroke={WHITE}
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {[0, LINE_STRIP].flatMap((offset) =>
          BROKEN.flatMap((b) =>
            [150, 100, 50].map((back) => {
              const x = offset + b.to - back;
              return (
                <path
                  key={`${offset}-${b.to}-${back}`}
                  d={`M ${x} ${ROAD.middle - 4} L ${x + 22} ${ROAD.middle - 16} M ${x + 22} ${ROAD.middle - 16} l -8 0 M ${x + 22} ${ROAD.middle - 16} l -3 7`}
                />
              );
            }),
          ),
        )}
      </g>
      <CentreStripes cuts={cuts} />
    </g>
  );
}

function CentreStripes({ cuts }: { cuts: readonly number[] }) {
  return (
    <g stroke={YELLOW} strokeWidth="3">
      {[0, LINE_STRIP].flatMap((offset) =>
        cuts.slice(0, -1).map((from, i) => {
          const to = cuts[i + 1] ?? LINE_STRIP;
          if (to <= from) return null;
          return (
            <line
              key={`${offset}-${from}`}
              x1={offset + from}
              y1={ROAD.middle}
              x2={offset + to}
              y2={ROAD.middle}
              strokeDasharray={i % 2 === 1 ? "14 10" : undefined}
            />
          );
        }),
      )}
    </g>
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
  const loop = useTracks(STRIPS, {
    duration: PERIOD,
    loop: true,
    paused: true,
    run: "moments",
    startAt: t,
  });
  const fault = passFault(t);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="m-0 text-[14px] font-bold text-ink">
        Drag along the road. When do the line and the road both let you?
      </p>
      <Table>
        <Frame
          label="The same road, stopped at the moment the slider shows."
          far={
            <g ref={loop.bind("line")} style={loop.rest("line")}>
              <CentreLine />
            </g>
          }
        >
          <g transform={`translate(${LORRY_X} ${MINE})`}>
            <Vehicle name="lorry" heading={0} />
          </g>
          <g ref={loop.bind("oncoming")} style={loop.rest("oncoming")}>
            <Oncoming />
          </g>
          <g transform={`translate(${CAR_X} ${MINE})`}>
            <Vehicle name="you" heading={0} />
          </g>
        </Frame>
      </Table>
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

const ONCOMING_LOOK: Record<"car" | "matatu", IsoVehicle> = {
  car: "car-silver",
  matatu: "matatu",
};

/** The oncoming lane's traffic along its strip, twice over for the loop. */
function Oncoming() {
  return (
    <>
      {[0, ONCOMING_STRIP].flatMap((offset) =>
        ONCOMING.map((v) => (
          <g
            key={`${offset}-${v.at}`}
            transform={`translate(${offset + VIEW + v.at + LENGTH[v.kind] / 2} ${THEIRS})`}
          >
            {v.kind === "boda" ? (
              <Boda heading={180} />
            ) : (
              <Vehicle name={ONCOMING_LOOK[v.kind]} heading={180} />
            )}
          </g>
        )),
      )}
    </>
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
  // The road only starts going by once the picture is final, so the 2.5D
  // to 3D switch never happens under the learner mid-task.
  const [settled, setSettled] = React.useState(false);
  // Show me: the loop jumps to a good moment and the pass plays.
  const [shown, setShown] = React.useState(false);
  const [pressed, setPressed] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  // What the picture plays: a road test's miss stays a miss.
  const phase = s.failed ? "wrong" : s.phase;
  const over = block.settled && !s.failed;
  const sheet = React.useMemo(() => whyWith(why, <PassMoments />), [why]);

  const loop = useTracks(STRIPS, {
    duration: PERIOD,
    loop: true,
    paused: over || phase === "wrong" || !active || !settled,
    run: `${run}-${over}-${shown}-${settled}`,
    startAt: over ? GOOD + PASS_LENGTH : shown ? GOOD : 0,
  });
  const done = phase === "done" || over;
  const you = useTracks(
    { you: done ? PASS_TRACK : phase === "wrong" ? LURCH : STILL },
    {
      duration: PASS_LENGTH,
      run: `${run}-${phase}-${over}`,
      finished: !pressed || phase === "waiting",
    },
  );

  const press = () => {
    if (!settled) return;
    // Judged at the moment drawn (the strips' own animation), with a
    // reaction time's grace (`reaction.ts`).
    const { fault } = judgePass(loop.now());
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
    // `press` reads the loop's clock, which is the same every render; the
    // footer only needs to follow the phase.
  }, [active, result, s, setFooter, save, complete, sheet]);

  return (
    <div className="flex flex-col gap-4">
      <Table>
        <Frame
          onSettled={setSettled}
          label="A two-way road. Your car follows a slow lorry while the yellow line down the middle changes between continuous and broken, and traffic comes the other way."
          far={
            <g ref={loop.bind("line")} style={loop.rest("line")}>
              <CentreLine />
              <Verge
                side="far"
                from={40}
                to={LINE_STRIP * 2}
                every={75}
                loop={LINE_STRIP}
              />
            </g>
          }
          near={
            <g ref={loop.bind("near")} style={loop.rest("near")}>
              <Verge
                side="near"
                from={78}
                to={LINE_STRIP * 2}
                every={75}
                loop={LINE_STRIP}
              />
            </g>
          }
        >
          <g transform={`translate(${LORRY_X} ${MINE})`}>
            <Vehicle name="lorry" heading={0} />
          </g>
          <g ref={loop.bind("oncoming")} style={loop.rest("oncoming")}>
            <Oncoming />
          </g>
          <g ref={you.bind("you")} style={you.rest("you")}>
            <Vehicle name="you" {...you.facing("you")} />
          </g>
        </Frame>
        {phase === "wrong" && !over ? (
          <SceneFlag key={s.misses}>{SAID[s.fault ?? "line"].flag}</SceneFlag>
        ) : null}
      </Table>
      <Prompt>{promptOf(children, [])}</Prompt>
    </div>
  );
}
