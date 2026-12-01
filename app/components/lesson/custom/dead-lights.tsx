/**
 * A crossroads whose traffic lights are not working, from above (lesson
 * 1.3), a custom block. The handbook's rule (p. 42): stop at the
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
  LANES,
  PERIOD,
  stillMoving,
  YOU,
  YOUR_LINE,
} from "~/lib/lesson/dead-lights";
import { trueFalseScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { Prompt, promptOf } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { whyWith } from "../why";
import { SceneChoice, type ScenePlay } from "./scene-choice";
import {
  GRASS,
  GroundDefs,
  Prop,
  SceneFlag,
  SceneFrame,
  TAR,
  Vehicle,
  WHITE,
  YELLOW,
} from "./street-art";
import { type Track, useTracks } from "./use-tracks";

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

/** A signal head with nothing lit. */
function DeadHead({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-5.5" y="-13" width="11" height="26" rx="3" fill="#15171b" />
      {[-7.5, 0, 7.5].map((dy) => (
        <circle key={dy} cy={dy} r="2.6" fill="#3d4148" />
      ))}
    </g>
  );
}

function Crossroads({ children }: { children?: React.ReactNode }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="A crossroads from above. Every traffic light is dark. Your car comes up from the bottom of the picture."
    >
      <GroundDefs />
      <rect width={W} height={H} fill={GRASS} />
      <rect x={LEFT} width={road} height={H} fill={TAR} />
      <rect y={TOP} width={W} height={road} fill={TAR} />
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
      {/* A town junction: a building and a few trees on its corners. */}
      <g transform="translate(52 92)">
        <Prop name="block-a" size={0.8} />
      </g>
      <g transform="translate(306 70)">
        <Prop name="tree-oak" size={0.8} />
      </g>
      <g transform="translate(38 290)">
        <Prop name="tree-round" size={0.9} />
      </g>
      <g transform="translate(318 292)">
        <Prop name="tree-palm" size={0.9} />
      </g>
      <DeadHead x={LEFT - 14} y={BOTTOM + 18} />
      <DeadHead x={RIGHT + 16} y={TOP - 42} />
      <DeadHead x={RIGHT + 18} y={BOTTOM + 16} />
      <DeadHead x={LEFT - 30} y={TOP - 14} />
      {children}
    </svg>
  );
}

// ---- choose: what does everyone do? -------------------------------------------

const NORTH = -90;
const start = { x: YOU.x, y: YOU.start, r: NORTH };
const waiting = { x: YOU.x, y: YOU.y, r: NORTH };
const away = { x: YOU.x, y: -40, r: NORTH };
const west = (x: number) => ({ x, y: LANES.west, r: 180 });
const south = (y: number) => ({ x: LANES.south, y, r: 90 });

const PLAY_SECONDS = 4.2;

type Cast = "you" | "matatu" | "facing";

/** Each outcome, as where everyone is at each second. */
const PLAYS: Record<"busy" | "quiet", Record<Outcome, Record<Cast, Track>>> = {
  busy: {
    // Everyone drives in at once, and nobody gets through.
    through: {
      you: [
        { t: 0, ...start, ease: "ease-out" },
        { t: 0.9, x: YOU.x, y: 186, r: NORTH },
        { t: PLAY_SECONDS, x: YOU.x, y: 186, r: NORTH },
      ],
      matatu: [
        { t: 0, ...west(318), ease: "ease-out" },
        { t: 0.9, ...west(212) },
        { t: PLAY_SECONDS, ...west(212) },
      ],
      facing: [
        { t: 0, ...south(26), ease: "ease-out" },
        { t: 0.9, ...south(118) },
        { t: PLAY_SECONDS, ...south(118) },
      ],
    },
    // Everyone stops, sees who is there, and goes one at a time.
    stop: {
      you: [
        { t: 0, ...start, ease: "ease-out" },
        { t: 0.8, ...waiting },
        { t: 1.6, ...waiting, ease: "ease-in" },
        { t: 2.6, ...away },
        { t: PLAY_SECONDS, ...away },
      ],
      matatu: [
        { t: 0, ...west(318), ease: "ease-out" },
        { t: 0.9, ...west(252) },
        { t: 2.5, ...west(252), ease: "ease-in" },
        { t: 3.4, ...west(-60) },
        { t: PLAY_SECONDS, ...west(-60) },
      ],
      facing: [
        { t: 0, ...south(26), ease: "ease-out" },
        { t: 0.9, ...south(62) },
        { t: 3.2, ...south(62), ease: "ease-in" },
        { t: PLAY_SECONDS, ...south(350) },
      ],
    },
  },
  quiet: {
    // The junction looked empty. The matatu was closer than it looked.
    through: {
      you: [
        { t: 0, ...start },
        { t: 1.5, ...away },
        { t: PLAY_SECONDS, ...away },
      ],
      matatu: [
        { t: 0, ...west(430), ease: "ease-out" },
        { t: 0.5, ...west(238) },
        { t: 1.5, ...west(232), ease: "ease-in" },
        { t: 2.6, ...west(-60) },
        { t: PLAY_SECONDS, ...west(-60) },
      ],
      facing: [
        { t: 0, ...south(-40) },
        { t: PLAY_SECONDS, ...south(-40) },
      ],
    },
    stop: {
      you: [
        { t: 0, ...start, ease: "ease-out" },
        { t: 0.8, ...waiting },
        { t: 2.2, ...waiting, ease: "ease-in" },
        { t: 3.2, ...away },
        { t: PLAY_SECONDS, ...away },
      ],
      matatu: [
        { t: 0, ...west(430) },
        { t: 0.3, ...west(430), ease: "ease-out" },
        { t: 1.4, ...west(252) },
        { t: 3.3, ...west(252), ease: "ease-in" },
        { t: PLAY_SECONDS, ...west(-60) },
      ],
      facing: [
        { t: 0, ...south(-40) },
        { t: PLAY_SECONDS, ...south(-40) },
      ],
    },
  },
};

/** Before anyone has decided: everyone on their way in. */
const ARRIVING: Record<"busy" | "quiet", Record<Cast, Track>> = {
  busy: {
    you: [start, start].map((p, t) => ({ t, ...p })),
    matatu: [west(318), west(318)].map((p, t) => ({ t, ...p })),
    facing: [south(26), south(26)].map((p, t) => ({ t, ...p })),
  },
  quiet: {
    you: [start, start].map((p, t) => ({ t, ...p })),
    matatu: [west(430), west(430)].map((p, t) => ({ t, ...p })),
    facing: [south(-40), south(-40)].map((p, t) => ({ t, ...p })),
  },
};

function ChooseScene({
  play,
  quiet,
}: {
  play: ScenePlay<Outcome>;
  quiet: boolean;
}) {
  const set = quiet ? "quiet" : "busy";
  const tracks = play.outcome ? PLAYS[set][play.outcome] : ARRIVING[set];
  const move = useTracks(tracks, {
    duration: play.outcome ? PLAY_SECONDS : 1,
    run: `${play.outcome}-${play.run}`,
    finished: play.finished || !play.outcome,
  });
  const wrong = play.outcome === "through";
  return (
    <SceneFrame>
      <Crossroads>
        <g ref={move.bind("matatu")} style={move.rest("matatu")}>
          <Vehicle kind="matatu" />
        </g>
        <g ref={move.bind("facing")} style={move.rest("facing")}>
          <Vehicle kind="car" />
        </g>
        <g ref={move.bind("you")} style={move.rest("you")}>
          <Vehicle kind="you" />
        </g>
      </Crossroads>
      {wrong ? (
        <SceneFlag key={play.run} delay={play.finished ? 0 : quiet ? 450 : 900}>
          {quiet ? "Near miss" : "Nobody gets through"}
        </SceneFlag>
      ) : null}
    </SceneFrame>
  );
}

// ---- go: when has everyone stopped? ---------------------------------------------

type GoState = { misses: number; phase: "waiting" | "wrong" | "done" };

const LOOP = Object.fromEntries(
  ACTORS.map((a) => [
    a.id,
    a.keys.map((k) => ({ ...k, r: a.kind === "walker" ? 0 : a.heading })),
  ]),
) as Record<string, Track>;

const GOOD = goodMoment();

const YOUR_MOVES: Record<GoState["phase"], Track> = {
  waiting: [
    { t: 0, ...waiting },
    { t: 1.6, ...waiting },
  ],
  // A lurch over the line, and no further.
  wrong: [
    { t: 0, ...waiting, ease: "ease-out" },
    { t: 0.3, x: YOU.x, y: YOU.y - 11, r: NORTH },
    { t: 1.6, x: YOU.x, y: YOU.y - 11, r: NORTH },
  ],
  done: [
    { t: 0, ...waiting, ease: "ease-in-out" },
    { t: 1.6, x: YOU.x, y: 34, r: NORTH },
  ],
};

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
  const moving = stillMoving(t);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="m-0 text-[14px] font-bold text-ink">
        Drag through the moment. When has everyone stopped?
      </p>
      <SceneFrame>
        <Crossroads>
          {ACTORS.map((a) => (
            <g key={a.id} ref={loop.bind(a.id)} style={loop.rest(a.id)}>
              <Vehicle kind={a.kind} />
            </g>
          ))}
          <g transform={`translate(${YOU.x} ${YOU.y}) rotate(${NORTH})`}>
            <Vehicle kind="you" />
          </g>
        </Crossroads>
      </SceneFrame>
      <Slider
        min={0}
        max={PERIOD - 0.1}
        step={0.1}
        value={[t]}
        thumbLabel="The moment, in seconds"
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
  const over = s.phase === "done" || block.settled;
  const sheet = React.useMemo(() => whyWith(why, <GoMoments />), [why]);

  const loop = useTracks(LOOP, {
    duration: PERIOD,
    loop: true,
    paused: over || s.phase !== "waiting" || !active,
    run: `${run}-${over}`,
    startAt: over ? GOOD : 0,
  });
  const you = useTracks(
    { you: YOUR_MOVES[over ? "done" : s.phase] },
    {
      duration: 1.6,
      run: `${run}-${s.phase}-${over}`,
      finished: s.phase === "waiting" || (over && !pressed),
    },
  );

  const go = React.useCallback(() => {
    const moving = stillMoving(loop.now());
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
          why: sheet,
        },
      );
      return;
    }
    cue(sound, "wrong");
    setCaught(names(moving));
    const next = { misses: s.misses + 1, phase: "wrong" as const };
    setS(next);
    save(next);
  }, [loop, s, sound, save, complete, sheet]);

  React.useEffect(() => {
    if (!active || result) return;
    if (s.phase === "waiting") {
      setFooter({
        tone: "neutral",
        message: "Watch everyone at the junction.",
        primary: { label: "Go", onClick: go },
      });
    } else if (s.phase === "wrong") {
      setFooter({
        tone: "wrong",
        title: "Not yet.",
        message: `${caught || "Someone was"} still moving. Go only when everyone else has stopped.`,
        why: sheet,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, s, caught, setFooter, save, complete, sheet]);

  return (
    <div className="flex flex-col gap-4">
      <SceneFrame>
        <Crossroads>
          {ACTORS.map((a) => (
            <g key={a.id} ref={loop.bind(a.id)} style={loop.rest(a.id)}>
              <Vehicle kind={a.kind} />
            </g>
          ))}
          <g ref={you.bind("you")} style={you.rest("you")}>
            <Vehicle kind="you" />
          </g>
        </Crossroads>
        {s.phase === "wrong" && !over ? (
          <SceneFlag key={s.misses}>Too soon</SceneFlag>
        ) : null}
      </SceneFrame>
      <Prompt>{promptOf(children, [])}</Prompt>
    </div>
  );
}
