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
import * as React from "react";

import { gapIsSafe } from "~/lib/lesson/junction-gap";
import { junctionRun } from "~/lib/lesson/junction-physics";
import { pickScore, trueFalseScore } from "~/lib/lesson/score";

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
import { picturesOf } from "./iso-stage";
import {
  type JunctionOutcome as Outcome,
  JunctionRoad as Road,
  type JunctionSign as Sign,
  YAW,
} from "./junction-road";
import { headingsOf } from "./use-tracks";

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  // Every way the physics turns them, in every choice.
  you: runHeadings("you"),
  matatu: runHeadings("matatu"),
  "car-blue": [0],
  "car-silver": [180],
  "tree-large": undefined,
  "tree-small": undefined,
  "tree-oak": undefined,
  "tree-round": undefined,
  bush: undefined,
  "house-a": undefined,
  "house-b": undefined,
  shop: undefined,
  lamp: [90, 180],
});

function runHeadings(id: "you" | "matatu"): number[] {
  const plays = ["roll", "stop", "slow", "join", "wait", "still"] as const;
  return plays.flatMap((play) => {
    const track = junctionRun(play, { boda: true, traffic: true }).tracks[id];
    return track ? headingsOf(track) : [];
  });
}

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
