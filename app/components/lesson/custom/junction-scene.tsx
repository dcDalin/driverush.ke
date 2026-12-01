/**
 * A side road joining a two-way main road, from above (lesson 1.1), a custom
 * block. Kenya drives on the left, so your car comes up the left half of the
 * side road and the near lane's traffic comes from your right.
 *
 * - `mode="choose"` (the default): a question with `<Option outcome>`s, and
 *   the scene plays out the answer picked, right or wrong: `roll` (rolls
 *   over the line as a boda boda comes), `stop` (stops at the line, waits,
 *   goes), `slow` (slows, sees it clear, goes). `predict` makes it a guess.
 * - `mode="gap"`: traffic keeps coming; press Go when there is a safe gap.
 */
import "./junction-scene.css";

import * as React from "react";

import {
  CONVOY,
  ENTRY_X,
  gapIsSafe,
  PERIOD,
  STRIP,
} from "~/lib/lesson/junction-gap";
import { pickScore, trueFalseScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { Option } from "../kit/choice";
import {
  AnswerButton,
  type AnswerState,
  partsOf,
  Prompt,
  promptOf,
} from "../kit/parts";
import { cue, useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";

type Outcome = "roll" | "stop" | "slow";

type Sign = "stop" | "give-way";

export function JunctionScene({
  sign,
  mode = "choose",
  predict,
  boda,
  why,
  children,
}: {
  id: string;
  sign: Sign;
  mode?: "choose" | "gap";
  predict?: boolean;
  /** A boda boda hidden behind the matatu, which comes out as you decide. */
  boda?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  return mode === "gap" ? (
    <GapTask sign={sign} why={why}>
      {children}
    </GapTask>
  ) : (
    <ChooseTask sign={sign} predict={predict} boda={boda} why={why}>
      {children}
    </ChooseTask>
  );
}

function ChooseTask({
  sign,
  predict,
  boda,
  why,
  children,
}: {
  sign: Sign;
  predict?: boolean;
  boda?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const options = partsOf(children, Option);
  const prompt = promptOf(children, [Option]);
  const rightAt = options.findIndex((o) => o.props.correct);

  const q = useQuestion<number>({
    block,
    predict,
    why,
    ready: (a) => a !== null,
    judge: (i) => ({
      right: predict ? true : Boolean(options[i]?.props.correct),
      message: options[i]?.props.because,
    }),
    score: (misses) => pickScore(options.length, misses),
  });

  const played =
    q.phase === "answering"
      ? null
      : q.phase === "revealed"
        ? options[rightAt]
        : q.answer === null
          ? null
          : options[q.answer];
  const outcome =
    block.settled && !played
      ? (options[rightAt]?.props.outcome as Outcome | undefined)
      : (played?.props.outcome as Outcome | undefined);

  const stateOf = (i: number): AnswerState => {
    const picked = q.answer === i;
    if (predict) return picked ? "picked" : "idle";
    if (q.phase === "wrong" && picked) return "wrong";
    if (q.showAnswer && i === rightAt) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(i) ? "ruled" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <Road
        sign={sign}
        outcome={outcome ?? null}
        runKey={`${q.phase}-${q.misses}`}
        boda={Boolean(boda) && !block.settled}
      />
      <Prompt>{prompt}</Prompt>
      <div role="group" className="flex flex-col gap-3">
        {options.map((o, i) => (
          <AnswerButton
            key={i}
            state={stateOf(i)}
            disabled={q.locked}
            onClick={() => q.setAnswer(i)}
          >
            {o.props.children}
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}

// ---- the gap task ---------------------------------------------------------

type GapState = { misses: number; phase: "waiting" | "wrong" | "done" };

function GapTask({
  sign,
  why,
  children,
}: {
  sign: Sign;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [s, setS] = React.useState<GapState>(
    () =>
      (block.savedState as GapState | undefined) ?? {
        misses: 0,
        phase: "waiting",
      },
  );
  const [run, setRun] = React.useState(0);
  const started = React.useRef(0);
  const { active, result, complete, setFooter, save, sound } = block;

  React.useEffect(() => {
    started.current = performance.now();
  }, [run]);

  const go = React.useCallback(() => {
    const seconds = (performance.now() - started.current) / 1000;
    if (gapIsSafe(seconds)) {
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
          title: "Good gap.",
          message: "You waited until nothing near was coming from your right.",
          why,
        },
      );
    } else {
      cue(sound, "wrong");
      const next = { misses: s.misses + 1, phase: "wrong" as const };
      setS(next);
      save(next);
    }
  }, [s, sound, save, complete, why]);

  React.useEffect(() => {
    if (!active || result) return;
    if (s.phase === "waiting") {
      setFooter({
        tone: "neutral",
        message: "Watch the traffic from your right.",
        primary: { label: "Go", onClick: go },
      });
    } else if (s.phase === "wrong") {
      setFooter({
        tone: "wrong",
        title: "Too soon.",
        message:
          "A vehicle was less than two seconds away. Wait for a real gap.",
        why,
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
                        "Let the three close vehicles pass. Then the next one is far enough away: go.",
                      why,
                    },
                  );
                },
              }
            : undefined,
      });
    }
  }, [active, result, s, go, setFooter, save, complete, why]);

  const prompt = promptOf(children, []);

  return (
    <div className="flex flex-col gap-4">
      <Road
        sign={sign}
        outcome={
          s.phase === "done" || block.settled
            ? "join"
            : s.phase === "wrong"
              ? "roll"
              : "wait"
        }
        runKey={`gap-${run}-${s.phase}`}
        convoy={{ paused: s.phase === "wrong", run }}
        boda={false}
      />
      <Prompt>{prompt}</Prompt>
    </div>
  );
}

// ---- the picture ------------------------------------------------------------

function Road({
  sign,
  outcome,
  runKey,
  boda,
  convoy,
}: {
  sign: Sign;
  outcome: Outcome | "join" | "wait" | null;
  runKey: string;
  boda: boolean;
  convoy?: { paused: boolean; run: number };
}) {
  const carClass =
    outcome === "roll"
      ? "jc-move jc-car-roll"
      : outcome === "stop"
        ? "jc-move jc-car-stop-go"
        : outcome === "slow"
          ? "jc-move jc-car-slow-go"
          : outcome === "join"
            ? "jc-move jc-car-join"
            : outcome === "wait"
              ? "jc-car-at-line"
              : "";
  const nearMiss = outcome === "roll" && (boda || convoy);

  return (
    <div className="scene-frame relative overflow-hidden rounded-soft border border-line">
      <svg
        viewBox="0 0 360 250"
        className="block h-auto w-full"
        role="img"
        aria-label={`A side road with a ${sign === "stop" ? "STOP" : "GIVE WAY"} sign joins a two-way main road. Traffic in the near lane comes from the right.`}
      >
        <rect width="360" height="250" fill="#7d9a6a" />
        {/* main road */}
        <rect y="70" width="360" height="80" fill="#3a3d44" />
        <line
          x1="0"
          y1="110"
          x2="360"
          y2="110"
          stroke="#e8e8e8"
          strokeWidth="2"
          strokeDasharray="14 10"
        />
        {/* side road */}
        <rect x="130" y="150" width="80" height="100" fill="#3a3d44" />
        <line
          x1="170"
          y1="168"
          x2="170"
          y2="250"
          stroke="#e8e8e8"
          strokeWidth="2"
          strokeDasharray="12 10"
        />
        {/* the line you stop or give way at */}
        <line
          x1="130"
          y1="154"
          x2="170"
          y2="154"
          stroke="#f4f4f4"
          strokeWidth={sign === "stop" ? 4 : 3}
          strokeDasharray={sign === "stop" ? undefined : "6 4"}
        />
        {/* the sign */}
        <g transform="translate(108 178)">
          <rect x="-1.5" y="0" width="3" height="34" fill="#cfd3d6" />
          {sign === "stop" ? (
            <g>
              <polygon
                points="-6,-15 6,-15 15,-6 15,6 6,15 -6,15 -15,6 -15,-6"
                fill="#c8102e"
                stroke="#fff"
                strokeWidth="1.5"
              />
              <text
                x="0"
                y="3"
                textAnchor="middle"
                fontSize="8"
                fontWeight="800"
                fill="#fff"
                fontFamily="system-ui, sans-serif"
              >
                STOP
              </text>
            </g>
          ) : (
            <polygon
              points="-15,-12 15,-12 0,14"
              fill="#fff"
              stroke="#c8102e"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          )}
        </g>

        {/* far lane: traffic going right, for life */}
        <g
          className="jc-move jc-matatu"
          key={`far-${runKey}`}
          style={{ animationDuration: "9s", animationDirection: "reverse" }}
        >
          <Vehicle kind="car" x={40} y={80} flip />
        </g>

        {convoy ? (
          <g
            key={`convoy-${convoy.run}`}
            className={cn("jc-convoy", convoy.paused && "jc-paused")}
            style={
              {
                "--jc-period": `${PERIOD}s`,
                "--jc-strip": STRIP,
              } as React.CSSProperties
            }
          >
            {[0, STRIP].map((offset) =>
              CONVOY.map((v) => (
                <Vehicle
                  key={`${offset}-${v.at}`}
                  kind={v.kind}
                  x={ENTRY_X + v.at + offset}
                  y={118}
                />
              )),
            )}
          </g>
        ) : (
          <>
            <g
              key={`matatu-${runKey}`}
              className={outcome ? "jc-move jc-matatu" : undefined}
            >
              <Vehicle kind="matatu" x={300} y={118} />
            </g>
            {boda ? (
              <g
                key={`boda-${runKey}`}
                className={
                  outcome
                    ? `jc-move ${outcome === "roll" ? "jc-boda-swerve" : "jc-boda"}`
                    : undefined
                }
              >
                <Vehicle kind="boda" x={322} y={124} />
              </g>
            ) : null}
          </>
        )}

        {/* your car */}
        <g key={`car-${runKey}`} className={carClass}>
          <rect x="140" y="196" width="22" height="38" rx="5" fill="#2f7fe0" />
          <rect x="143" y="201" width="16" height="9" rx="2" fill="#bfe0ff" />
        </g>
      </svg>
      {nearMiss ? (
        <span
          key={`flash-${runKey}`}
          className="jc-flash absolute top-3 left-3 rounded-soft bg-danger px-2.5 py-1 text-[14px] font-bold text-danger-foreground"
          style={
            {
              "--jc-flash-delay": convoy ? "0ms" : "650ms",
            } as React.CSSProperties
          }
        >
          Near miss
        </span>
      ) : null}
    </div>
  );
}

function Vehicle({
  kind,
  x,
  y,
  flip,
}: {
  kind: "car" | "matatu" | "boda";
  x: number;
  y: number;
  flip?: boolean;
}) {
  if (kind === "boda") {
    return (
      <g transform={`translate(${x} ${y})`}>
        <rect width="20" height="7" rx="3" fill="#1d1f24" />
        <circle cx="9" cy="3.5" r="4.5" fill="#f28c28" />
      </g>
    );
  }
  const w = kind === "matatu" ? 54 : 34;
  return (
    <g
      transform={`translate(${x} ${y})${flip ? ` scale(-1 1) translate(${-w} 0)` : ""}`}
    >
      <rect
        width={w}
        height="22"
        rx="4"
        fill={kind === "matatu" ? "#f2c94c" : "#d9dde1"}
      />
      <rect
        x="3"
        y="4"
        width="8"
        height="14"
        rx="2"
        fill="#3a3d44"
        opacity="0.7"
      />
    </g>
  );
}
