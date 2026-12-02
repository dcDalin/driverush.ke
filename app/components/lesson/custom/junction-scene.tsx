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

import { closestPass, judgeGo } from "~/lib/lesson/junction-gap";
import { joinedAt, junctionRun } from "~/lib/lesson/junction-physics";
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
import { REVEAL_AFTER } from "./scene-choice";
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
  const plays = [
    "roll",
    "stop",
    "slow",
    "join",
    "wait",
    "still",
    "lurch",
  ] as const;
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
    // The verdict lands once the scene has played its moment.
    revealAfter: REVEAL_AFTER,
    choices: options.length,
  });

  // Show me plays the right answer; anything else plays the answer given.
  const played =
    q.phase === "answering"
      ? null
      : q.phase === "revealed" && (q.shown || q.answer === null)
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
    if (q.wrongShown && picked && i !== rightAt) return "wrong";
    if (q.showAnswer && i === rightAt) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(i) ? "ruled" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <Road
        sign={sign}
        outcome={outcome ?? null}
        // One run per Check: the verdict landing does not restart it.
        runKey={`${q.phase === "answering" ? "idle" : "play"}-${q.checks}`}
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

type GapState = {
  misses: number;
  /** `joining`: a good Go, the car turning in before the verdict (not saved). */
  phase: "waiting" | "joining" | "wrong" | "done";
  /** A road test's one go went too soon. */
  failed?: boolean;
};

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
  // After a too-soon Go: when the nearest vehicle goes by (the near miss).
  const [missAt, setMissAt] = React.useState<number | undefined>(undefined);
  // The traffic only starts once the picture is final: the strip (and so
  // the clock it is judged on) starts again from 0 then.
  const [settled, setSettled] = React.useState(false);
  const strip = React.useRef<SVGGElement>(null);
  const started = React.useRef(0);
  const joining = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(joining.current), []);
  const { active, result, complete, setFooter, save, sound } = block;

  React.useEffect(() => {
    started.current = performance.now();
  }, [run]);

  // The press is judged on the moment the strip is drawn at: its own CSS
  // animation's time, so the picture and the verdict cannot disagree.
  const stripSeconds = () => {
    const animation = strip.current?.getAnimations?.()[0];
    const ms = Number(animation?.currentTime ?? NaN);
    return Number.isFinite(ms)
      ? ms / 1000
      : (performance.now() - started.current) / 1000;
  };

  const go = React.useCallback(() => {
    if (!settled) return;
    const now = stripSeconds();
    const judged = judgeGo(now);
    if (judged.good) {
      // The car pulls out and turns in; the verdict lands once it is in
      // its lane, so the learner sees the gap was good.
      setS({ ...s, phase: "joining" });
      setFooter({ tone: "neutral", title: "Watch…" });
      window.clearTimeout(joining.current);
      joining.current = window.setTimeout(
        () => {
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
              message:
                "You waited until nothing near was coming from your right.",
              why: block.test ? undefined : why,
            },
          );
        },
        block.preview ? 0 : Math.round(joinedAt() * 1000),
      );
    } else if (block.test) {
      // A road test: one go, then on. The traffic still goes by.
      cue(sound, "wrong");
      setMissAt(closestPass(now));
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
          message: "A vehicle was less than two seconds away.",
        },
      );
    } else {
      cue(sound, "wrong");
      // The traffic keeps coming; the car pulls out and stamps on the
      // brakes, and the flag lands as the nearest vehicle goes by.
      setMissAt(closestPass(now));
      const next = { misses: s.misses + 1, phase: "wrong" as const };
      setS(next);
      save(next);
    }
    // `stripSeconds` reads the strip's own animation when pressed.
  }, [
    s,
    sound,
    save,
    complete,
    why,
    settled,
    block.test,
    block.preview,
    setFooter,
  ]);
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
        message: "Watch the traffic from your right.",
        primary: { label: "Go", onClick: () => goLatest.current() },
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
          s.failed
            ? "lurch"
            : s.phase === "done" || s.phase === "joining" || block.settled
              ? "join"
              : s.phase === "wrong"
                ? "lurch"
                : "wait"
        }
        // Joining and then done is one drive: the verdict must not restart it.
        runKey={`gap-${run}-${s.phase === "joining" ? "done" : s.phase}`}
        convoy={{
          paused: !settled,
          run: settled ? run + 1000 : run,
          ref: strip,
          missAt,
        }}
        onSettled={setSettled}
        boda={false}
      />
      <Prompt>{prompt}</Prompt>
    </div>
  );
}
