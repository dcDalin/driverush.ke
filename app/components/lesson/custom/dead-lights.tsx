/**
 * A crossroads whose traffic lights are not working, on the scenes' stage
 * (`iso-stage.tsx`; lesson 1.3), a custom block. The handbook's rule (p. 42): stop at the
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

import * as React from "react";

import { Slider } from "~/components/ui/slider";
import {
  ACTORS,
  goodMoment,
  JUNCTION,
  PERIOD,
  YOU,
  YOUR_LINE,
} from "~/lib/lesson/dead-lights";
import {
  chooseRun,
  goLoop,
  seenMoving,
  yourMove,
} from "~/lib/lesson/dead-lights-physics";
import { judgedAt } from "~/lib/lesson/reaction";
import { trueFalseScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { Prompt, promptOf } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { whyWith } from "../why";
import {
  Block,
  Boda,
  IsoStage,
  type IsoVehicle,
  picturesOf,
  StageClip,
  Stand,
  Thing,
  useCamera,
  Vehicle,
} from "./iso-stage";
import { SceneChoice, type ScenePlay } from "./scene-choice";
import {
  GRASS,
  KERB,
  PAVEMENT,
  SceneFlag,
  TAR,
  WHITE,
  YELLOW,
} from "./street-art";
import { headingsOf, type Track, useTracks } from "./use-tracks";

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

/** The camera's turn: your arm comes at you from the front left. */
const YAW = -22.5;

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  // Every way the physics turns them, in every run (a crash's spin too).
  you: runHeadings("you"),
  matatu: runHeadings("matatu"),
  lorry: runHeadings("lorry"),
  "car-silver": runHeadings("car-silver"),
  "woman-walk": [0],
  "man-stand": [90],
  "block-a": [90],
  "house-c": [90],
  "tree-oak": undefined,
  "tree-round": undefined,
  "tree-palm": undefined,
  "tree-small": undefined,
  lamp: [180],
});

/** Every heading one picture takes across the scene's runs. */
function runHeadings(
  name: "you" | "matatu" | "lorry" | "car-silver",
): number[] {
  const tracks: Track[] = [];
  for (const set of ["busy", "quiet"] as const) {
    for (const outcome of ["through", "stop", null] as const) {
      const run = chooseRun(set, outcome).tracks;
      if (name === "you") tracks.push(run.you);
      if (name === "matatu") tracks.push(run.matatu);
      if (name === "car-silver") tracks.push(run.facing);
    }
  }
  const loop = goLoop();
  if (name === "matatu") tracks.push(loop.matatu);
  if (name === "lorry") tracks.push(loop.lorry);
  if (name === "car-silver") tracks.push(loop.car);
  if (name === "you") {
    for (const move of ["waiting", "wrong", "done"] as const) {
      tracks.push(yourMove(move).track);
    }
  }
  return [...new Set(tracks.flatMap((t) => headingsOf(t)))];
}

/** Its frame: the table the stage stands on. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
      {children}
    </div>
  );
}

/** A traffic light on its pole, its head to you, with nothing lit. */
function DeadSignal({ x, y }: { x: number; y: number }) {
  const cam = useCamera();
  const pole = 30 * cam.rise;
  return (
    <Stand x={x} y={y}>
      <ellipse cx="2" cy="0.5" rx="5" ry="2" fill="#050608" opacity="0.3" />
      <rect x="-1.3" y={-pole} width="2.6" height={pole} fill="#5b6068" />
      <g transform={`translate(0 ${-pole - 12})`}>
        <rect x="-6" y="-13" width="12" height="27" rx="2.6" fill="#15171b" />
        <rect x="-6" y="-13" width="3" height="27" rx="1.5" fill="#2a2d33" />
        {[-7.5, 0, 7.5].map((dy) => (
          <g key={dy}>
            <circle cy={dy} r="2.8" fill="#3d4148" />
            <path
              d={`M -3.6 ${dy - 2.4} a 3.8 3.8 0 0 1 7.2 0`}
              fill="none"
              stroke="#0b0c0e"
              strokeWidth="1.4"
            />
          </g>
        ))}
      </g>
    </Stand>
  );
}

/** Pavement along one edge of a corner, a kerb high. */
const pave = (x: number, y: number, w: number, h: number) => (
  <Block x={x} y={y} w={w} h={h} z={2.2} fill={PAVEMENT} side={KERB} />
);

/**
 * The crossroads, with what stands on its far corners; `children` (the
 * traffic) is drawn between the far corners and the near ones, and `near`
 * (your car) last of all.
 */
function Crossroads({
  children,
  near,
  onSettled,
}: {
  children?: React.ReactNode;
  near?: React.ReactNode;
  /** The picture is final (3D up, or not coming): a timing task may start. */
  onSettled?: (settled: boolean) => void;
}) {
  const P = 12;
  return (
    <IsoStage
      width={W}
      height={H}
      yaw={YAW}
      top={56}
      onSettled={onSettled}
      label="A crossroads from above. Every traffic light is dark. Your car comes up from the bottom of the picture."
    >
      <rect width={W} height={H} fill={GRASS} />
      <rect x={LEFT} width={road} height={H} fill={TAR} />
      <rect y={TOP} width={W} height={road} fill={TAR} />
      {/* pavements round each corner */}
      {pave(0, TOP - P, LEFT, P)}
      {pave(LEFT - P, 0, P, TOP - P)}
      {pave(RIGHT, TOP - P, W - RIGHT, P)}
      {pave(RIGHT, 0, P, TOP - P)}
      {pave(0, BOTTOM, LEFT, P)}
      {pave(LEFT - P, BOTTOM + P, P, H - BOTTOM - P)}
      {pave(RIGHT, BOTTOM, W - RIGHT, P)}
      {pave(RIGHT, BOTTOM + P, P, H - BOTTOM - P)}
      {/* the yellow line down the middle of each arm */}
      <g stroke={YELLOW} strokeWidth="2" strokeDasharray="12 9">
        <line x1={cx} y1="0" x2={cx} y2={TOP - 28} />
        <line x1={cx} y1={BOTTOM + 8} x2={cx} y2={H} />
        <line x1="0" y1={cy} x2={LEFT - 8} y2={cy} />
        <line x1={RIGHT + 8} y1={cy} x2={W} y2={cy} />
      </g>
      {/* where each arm stops */}
      <g stroke={WHITE} strokeWidth="4">
        <line x1={LEFT} y1={YOUR_LINE} x2={cx} y2={YOUR_LINE} />
        <line x1={cx} y1={TOP - 26} x2={RIGHT} y2={TOP - 26} />
        <line x1={RIGHT + 4} y1={cy} x2={RIGHT + 4} y2={BOTTOM} />
        <line x1={LEFT - 4} y1={TOP} x2={LEFT - 4} y2={cy} />
      </g>
      {/* the crossing on the far arm */}
      <g fill={WHITE}>
        {Array.from({ length: 7 }, (_, i) => (
          <rect
            key={i}
            x={LEFT + 3 + i * 11}
            y={TOP - 21}
            width="7"
            height="17"
          />
        ))}
      </g>

      {/* A town junction: buildings and trees on the far corners. */}
      <Thing name="tree-small" x={16} y={20} />
      <Thing name="block-a" x={66} y={52} size={0.72} />
      <Thing name="house-c" x={296} y={46} size={0.72} />
      <Thing name="tree-oak" x={344} y={84} size={0.85} />
      <DeadSignal x={LEFT - 30} y={TOP - 14} />
      <DeadSignal x={RIGHT + 16} y={TOP - 42} />
      <Thing name="man-stand" x={RIGHT + 8} y={TOP - 8} />

      <StageClip width={W} height={H} tall={26}>
        {children}
      </StageClip>

      {/* the near corners */}
      <DeadSignal x={LEFT - 14} y={BOTTOM + 18} />
      <DeadSignal x={RIGHT + 18} y={BOTTOM + 16} />
      <Thing name="lamp" x={RIGHT + 8} y={BOTTOM + 60} heading={180} />
      <Thing name="tree-round" x={44} y={264} size={0.9} />
      <Thing name="tree-palm" x={318} y={282} size={0.85} />
      <StageClip width={W} height={H} tall={26}>
        {near}
      </StageClip>
    </IsoStage>
  );
}

/** One of the others at the junction, as its kind is drawn, heading as its track does. */
function Actor({
  kind,
  heading,
  turns,
}: {
  kind: "matatu" | "boda" | "walker" | "lorry" | "car";
  heading: number;
  turns?: readonly number[];
}) {
  if (kind === "boda") return <Boda heading={heading} />;
  if (kind === "walker") return <Thing name="woman-walk" heading={heading} />;
  const name: IsoVehicle = kind === "car" ? "car-silver" : kind;
  return <Vehicle name={name} heading={heading} turns={turns} />;
}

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
  const run = chooseRun(set, play.outcome);
  const move = useTracks(run.tracks, {
    duration: run.seconds,
    run: `${play.outcome}-${play.run}`,
    finished: play.finished || !play.outcome,
  });
  return (
    <Frame>
      <Crossroads
        near={
          <g ref={move.bind("you")} style={move.rest("you")}>
            <Vehicle name="you" {...move.facing("you")} />
          </g>
        }
      >
        <g ref={move.bind("facing")} style={move.rest("facing")}>
          <Vehicle name="car-silver" {...move.facing("facing")} />
        </g>
        <g ref={move.bind("matatu")} style={move.rest("matatu")}>
          <Vehicle name="matatu" {...move.facing("matatu")} />
        </g>
      </Crossroads>
      {run.flag ? (
        <SceneFlag
          key={play.run}
          delay={play.finished ? 0 : Math.round(run.flag.at * 1000)}
        >
          {run.flag.text}
        </SceneFlag>
      ) : null}
    </Frame>
  );
}

// ---- go: when has everyone stopped? ---------------------------------------------

type GoState = {
  misses: number;
  phase: "waiting" | "wrong" | "done";
  /** A road test's one go was too soon: it stays on screen as it landed. */
  failed?: boolean;
};

/** The others' twelve seconds, played by the physics, to the rules' timetable. */
const LOOP = goLoop() as Record<string, Track>;

const GOOD = goodMoment();

/** The others, far lanes first, so nearer ones are drawn over them. */
const DRAW_ORDER = ["walker", "boda", "car", "matatu", "lorry"];
const DRAWN = [...ACTORS].sort(
  (a, b) => DRAW_ORDER.indexOf(a.id) - DRAW_ORDER.indexOf(b.id),
);

/** The others the learner can see moving at `t`, as the feedback names them. */
function whoMoves(t: number) {
  const seen = seenMoving(t);
  return ACTORS.filter((a) => (seen as readonly string[]).includes(a.id));
}

function names(list: readonly { name: string }[]): string {
  const all = list.map((a, i) => (i === 0 ? a.name : a.name.toLowerCase()));
  if (all.length < 2) return `${all[0] ?? "Someone"} was`;
  return `${all.slice(0, -1).join(", ")} and ${all.at(-1)} were`;
}

/**
 * In the "Why?" sheet: the same junction, stopped, with a slider through
 * its twelve seconds. Dragging it shows who is still moving at each moment,
 * and so when the rule says go.
 */
function GoMoments() {
  const [t, setT] = React.useState(0);
  const loop = useTracks(LOOP, {
    duration: PERIOD,
    loop: true,
    paused: true,
    run: "moments",
    startAt: t,
  });
  const moving = whoMoves(t);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="m-0 text-[14px] font-bold text-ink">
        Drag through the moment. When has everyone stopped?
      </p>
      <Frame>
        <Crossroads
          near={
            <g transform={`translate(${YOU.x} ${YOU.y})`}>
              <Vehicle name="you" heading={-90} />
            </g>
          }
        >
          {DRAWN.map((a) => (
            <g key={a.id} ref={loop.bind(a.id)} style={loop.rest(a.id)}>
              <Actor kind={a.kind} {...loop.facing(a.id)} />
            </g>
          ))}
        </Crossroads>
      </Frame>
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

  // The others only start once the picture is final, and from the start.
  const [settled, setSettled] = React.useState(false);
  const loop = useTracks(LOOP, {
    duration: PERIOD,
    loop: true,
    paused: over || shown !== "waiting" || !active || !settled,
    run: `${run}-${over}-${settled}`,
    startAt: over ? GOOD : 0,
  });
  const mine = yourMove(over ? "done" : shown);
  const you = useTracks(
    { you: mine.track },
    {
      duration: mine.seconds,
      run: `${run}-${shown}-${over}`,
      finished: shown === "waiting" || (over && !pressed),
    },
  );

  const go = React.useCallback(() => {
    if (!settled) return;
    // Judged at the moment drawn (the loop's own animation), with a
    // reaction time's grace (`reaction.ts`).
    const judged = judgedAt(loop.now(), (at) => seenMoving(at).length === 0);
    const moving = judged.good ? [] : whoMoves(loop.now());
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
  }, [loop, s, sound, save, complete, sheet, settled, block.test]);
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
    // `go` changes with the loop's handle every render; the footer only
    // needs to follow the phase.
  }, [active, result, s, caught, setFooter, save, complete, sheet]);

  return (
    <div className="flex flex-col gap-4">
      <Frame>
        <Crossroads
          onSettled={setSettled}
          near={
            <g ref={you.bind("you")} style={you.rest("you")}>
              <Vehicle name="you" {...you.facing("you")} />
            </g>
          }
        >
          {DRAWN.map((a) => (
            <g key={a.id} ref={loop.bind(a.id)} style={loop.rest(a.id)}>
              <Actor kind={a.kind} {...loop.facing(a.id)} />
            </g>
          ))}
        </Crossroads>
        {shown === "wrong" && !over ? (
          <SceneFlag key={s.misses}>Too soon</SceneFlag>
        ) : null}
      </Frame>
      <Prompt>{promptOf(children, [])}</Prompt>
    </div>
  );
}
