/**
 * A two-way road from above with a slow lorry ahead of you (lesson 1.4), a
 * custom block. The yellow line down the middle says whether you may pass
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
import {
  BROKEN,
  CAR,
  goodMoment,
  LINE_STRIP,
  LORRY,
  ONCOMING,
  ONCOMING_STRIP,
  PASS_SECONDS,
  passFault,
  PERIOD,
  VIEW,
} from "~/lib/lesson/overtake";
import { ROAD_LINES, type RoadLine } from "~/lib/lesson/road-lines";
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
  LENGTH,
  SceneFlag,
  SceneFrame,
  TAR,
  Vehicle,
  YELLOW,
} from "./street-art";
import { type Key, type Track, useTracks } from "./use-tracks";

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

function Bush({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="8" fill="#0d5720" />
      <circle cx="-1.5" cy="-1.5" r="6" fill="#126b27" />
      <circle cx="4" cy="-3.5" r="4" fill="#1a8a36" />
    </g>
  );
}

function Frame({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <svg
      viewBox={`0 0 ${VIEW} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label={label}
    >
      <GroundDefs />
      <rect width={VIEW} height={H} fill={GRASS} />
      <rect
        y={ROAD.top}
        width={VIEW}
        height={ROAD.bottom - ROAD.top}
        fill={TAR}
      />
      {children}
    </svg>
  );
}

/** Out round the lorry and back in, starting at `t0`. */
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

const PLAY_SECONDS = 4.6;
const STRIP = 312;

/** The matatu coming the other way, by where its middle is. */
const coming = (x: number): Omit<Key, "t"> => ({ x, y: THEIRS, r: 180 });

function chooseTracks(
  outcome: Outcome | null,
  broken: boolean,
  oncoming: boolean,
): { you: Track; matatu: Track; flag: { text: string; at: number } | null } {
  const still: Track = [here, hold(here, PLAY_SECONDS)];
  const gone: Track = [
    { t: 0, ...coming(460) },
    { t: PLAY_SECONDS, ...coming(460) },
  ];
  if (!outcome) return { you: still, matatu: gone, flag: null };

  if (outcome === "overtake" && oncoming) {
    // Out, a matatu right there, and back in behind the lorry.
    return {
      you: [
        { ...here, ease: "ease-in" },
        { t: 0.3, x: CAR_X + 18, y: ROAD.middle, r: 26 },
        { t: 0.6, x: CAR_X + 40, y: THEIRS, r: 0 },
        { t: 0.9, x: CAR_X + 52, y: THEIRS, r: 0 },
        { t: 1.2, x: CAR_X + 34, y: ROAD.middle, r: -24 },
        { t: 1.6, x: CAR_X, y: MINE, r: 0 },
        { t: PLAY_SECONDS, x: CAR_X, y: MINE, r: 0 },
      ],
      matatu: [
        { t: 0, ...coming(460), ease: "ease-out" },
        { t: 0.9, ...coming(226) },
        { t: 1.5, ...coming(214), ease: "ease-in" },
        { t: 2.8, ...coming(-40) },
        { t: PLAY_SECONDS, ...coming(-40) },
      ],
      flag: { text: "Near miss", at: 800 },
    };
  }
  if (outcome === "overtake") {
    const keys = pass(0);
    const last = keys.at(-1) ?? here;
    return {
      you: [...keys, hold(last, PLAY_SECONDS)],
      matatu: gone,
      flag: broken ? null : { text: "Over a continuous line", at: 400 },
    };
  }
  // Wait: whatever is coming goes by. Then, on a broken line, you pass.
  const matatu: Track = oncoming
    ? [
        { t: 0, ...coming(460) },
        { t: 0.3, ...coming(460) },
        { t: 2, ...coming(-40) },
        { t: PLAY_SECONDS, ...coming(-40) },
      ]
    : gone;
  if (!broken || !oncoming) return { you: still, matatu, flag: null };
  const keys = pass(2.2);
  return {
    you: [here, ...keys, hold(keys.at(-1) ?? here, PLAY_SECONDS)],
    matatu,
    flag: null,
  };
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
  const { you, matatu, flag } = chooseTracks(play.outcome, broken, oncoming);
  const move = useTracks(
    { you, matatu },
    {
      duration: PLAY_SECONDS,
      run: `${play.outcome}-${play.run}`,
      finished: play.finished || !play.outcome,
    },
  );
  return (
    <SceneFrame>
      <Frame
        label={`A two-way road from above. Your car follows a slow lorry. The line down the middle is ${broken ? "broken" : "continuous"} yellow.`}
      >
        <g
          className="scene-scroll"
          style={
            {
              "--scene-strip": STRIP,
              "--scene-period": "3.9s",
            } as React.CSSProperties
          }
        >
          <line
            x1="0"
            y1={ROAD.middle}
            x2={VIEW + STRIP}
            y2={ROAD.middle}
            stroke={YELLOW}
            strokeWidth="3"
            strokeDasharray={broken ? "14 10" : undefined}
          />
          {Array.from({ length: 10 }, (_, i) => (
            <Bush key={i} x={30 + i * 78} y={i % 2 === 0 ? 16 : 139} />
          ))}
        </g>
        <g transform={`translate(${LORRY_X} ${MINE})`}>
          <Vehicle kind="lorry" />
        </g>
        <g ref={move.bind("matatu")} style={move.rest("matatu")}>
          <Vehicle kind="matatu" />
        </g>
        <g ref={move.bind("you")} style={move.rest("you")}>
          <Vehicle kind="you" />
        </g>
      </Frame>
      {flag ? (
        <SceneFlag key={play.run} delay={play.finished ? 0 : flag.at}>
          {flag.text}
        </SceneFlag>
      ) : null}
    </SceneFrame>
  );
}

// ---- pass: when do the line and the road both let you? ---------------------------

type Fault = NonNullable<ReturnType<typeof passFault>>;
type PassState = {
  misses: number;
  phase: "waiting" | "wrong" | "done";
  fault?: Fault;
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

const STRIPS: Record<"line" | "oncoming", Track> = {
  line: [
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
      <SceneFrame>
        <Frame label="The same road, stopped at the moment the slider shows.">
          <g ref={loop.bind("line")} style={loop.rest("line")}>
            <CentreLine />
          </g>
          <g ref={loop.bind("oncoming")} style={loop.rest("oncoming")}>
            <Oncoming />
          </g>
          <g transform={`translate(${LORRY_X} ${MINE})`}>
            <Vehicle kind="lorry" />
          </g>
          <g transform={`translate(${CAR_X} ${MINE})`}>
            <Vehicle kind="you" />
          </g>
        </Frame>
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

/** The oncoming lane's traffic along its strip, twice over for the loop. */
function Oncoming() {
  return (
    <>
      {[0, ONCOMING_STRIP].flatMap((offset) =>
        ONCOMING.map((v) => (
          <g
            key={`${offset}-${v.at}`}
            transform={`translate(${offset + VIEW + v.at + LENGTH[v.kind] / 2} ${THEIRS}) rotate(180)`}
          >
            <Vehicle kind={v.kind} />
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
  // Show me: the loop jumps to a good moment and the pass plays.
  const [shown, setShown] = React.useState(false);
  const [pressed, setPressed] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  const over = block.settled;
  const sheet = React.useMemo(() => whyWith(why, <PassMoments />), [why]);

  const loop = useTracks(STRIPS, {
    duration: PERIOD,
    loop: true,
    paused: over || s.phase === "wrong" || !active,
    run: `${run}-${over}-${shown}`,
    startAt: over ? GOOD + PASS_LENGTH : shown ? GOOD : 0,
  });
  const done = s.phase === "done" || over;
  const you = useTracks(
    { you: done ? PASS_TRACK : s.phase === "wrong" ? LURCH : STILL },
    {
      duration: PASS_LENGTH,
      run: `${run}-${s.phase}-${over}`,
      finished: !pressed || s.phase === "waiting",
    },
  );

  const press = () => {
    const fault = passFault(loop.now());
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
          why: sheet,
        },
      );
      return;
    }
    cue(sound, "wrong");
    const next: PassState = { misses: s.misses + 1, phase: "wrong", fault };
    setS(next);
    save(next);
  };

  React.useEffect(() => {
    if (!active || result) return;
    if (s.phase === "waiting") {
      setFooter({
        tone: "neutral",
        message: "Watch the line beside you, and the road ahead.",
        primary: { label: "Overtake", onClick: press },
      });
    } else if (s.phase === "wrong") {
      setFooter({
        tone: "wrong",
        title: "Not there.",
        message: SAID[s.fault ?? "line"].message,
        why: sheet,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, s, setFooter, save, complete, sheet]);

  return (
    <div className="flex flex-col gap-4">
      <SceneFrame>
        <Frame label="A two-way road from above. Your car follows a slow lorry while the yellow line down the middle changes between continuous and broken, and traffic comes the other way.">
          <g ref={loop.bind("line")} style={loop.rest("line")}>
            <CentreLine />
            {Array.from({ length: 16 }, (_, i) => (
              <Bush key={i} x={40 + i * 150} y={i % 2 === 0 ? 16 : 139} />
            ))}
          </g>
          <g ref={loop.bind("oncoming")} style={loop.rest("oncoming")}>
            <Oncoming />
          </g>
          <g transform={`translate(${LORRY_X} ${MINE})`}>
            <Vehicle kind="lorry" />
          </g>
          <g ref={you.bind("you")} style={you.rest("you")}>
            <Vehicle kind="you" />
          </g>
        </Frame>
        {s.phase === "wrong" && !over ? (
          <SceneFlag key={s.misses}>{SAID[s.fault ?? "line"].flag}</SceneFlag>
        ) : null}
      </SceneFrame>
      <Prompt>{promptOf(children, [])}</Prompt>
    </div>
  );
}
