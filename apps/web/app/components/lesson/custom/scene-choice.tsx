/**
 * A scene with a decision under it: the learner picks one of the
 * `<Option outcome>`s, and the scene plays that outcome out, right or wrong
 * (after Show me, the right one). `predict` makes it a guess. The scene is
 * drawn by the block that uses this (`scene`), which is told what to play.
 */
import * as React from "react";

import { pickScore } from "~/lib/lesson/score";

import {
  GatedAnswers,
  SceneShownContext,
  useGateState,
  WatchGateContext,
} from "../kit/answer-gate";
import { Option } from "../kit/choice";
import {
  AnswerButton,
  type AnswerState,
  partsOf,
  Prompt,
  promptOf,
  seededShuffle,
} from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { WhyScene } from "../why";
import { type SceneAsk, SceneAskContext } from "../world3d/scene-cue";
import { SceneMomentContext, useMomentWait } from "../world3d/scene-moment";
import { SceneDoneContext } from "../world3d/teach";

export type ScenePlay<Outcome extends string> = {
  /** What to play; null while the learner is still deciding. */
  outcome: Outcome | null;
  /** Changes whenever a play should start again. */
  run: string;
  /** Show how the outcome ends, without the journey (a block scrolled back to). */
  finished: boolean;
};

/** How long a scene plays an answer out before its verdict shows (ms). */
export const REVEAL_AFTER = 1400;

export function SceneChoice<Outcome extends string>({
  predict,
  why,
  scene,
  momentOf,
  live,
  fallbackOutcome,
  children,
}: {
  predict?: boolean;
  /** What to play for an option that names no `outcome` (`<PredictScene>`: the story goes on). */
  fallbackOutcome?: Outcome;
  why?: string;
  scene: (play: ScenePlay<Outcome>) => React.ReactNode;
  /**
   * When an outcome's moment comes, in seconds (a near miss, a stop): the
   * verdict waits until just after it, never less than `REVEAL_AFTER`.
   */
  momentOf?: (outcome: Outcome) => number;
  /**
   * The scene's run is played live: its moment is known only when it is
   * shown, and the verdict waits for the stage to say so
   * (`SceneMomentContext`), never less than `REVEAL_AFTER`.
   */
  live?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const options = partsOf(children, Option);
  const prompt = promptOf(children, [Option]);
  const rightAt = options.findIndex((o) => o.props.correct);
  // Shown in a mixed order, as a `<Choice>`'s are; a guess keeps the
  // written one. Answers are kept by the option's place in the lesson.
  const order = React.useMemo(() => {
    const written = Array.from({ length: options.length }, (_, i) => i);
    return predict ? written : seededShuffle(written, block.id);
  }, [options.length, predict, block.id]);

  // A scene that must be watched first holds the answers back until it is.
  const gate = useGateState();
  const seen = useMomentWait(REVEAL_AFTER);
  const waiting = gate.reason !== null && !block.settled && !block.preview;
  const q = useQuestion<number>({
    block,
    predict,
    why,
    // The scene plays the choice out before the verdict lands: past its
    // moment, where the scene says when that is.
    revealAfter: (i) => {
      if (live) return seen.wait();
      const outcome =
        (options[i]?.props.outcome as Outcome | undefined) ?? fallbackOutcome;
      const moment = outcome && momentOf ? momentOf(outcome) : 0;
      return Math.max(REVEAL_AFTER, Math.round((moment + 0.4) * 1000));
    },
    choices: options.length,
    ready: (a) => a !== null && !waiting,
    judge: (i) => ({
      right: predict ? true : Boolean(options[i]?.props.correct),
      message: options[i]?.props.because,
    }),
    score: (misses) => pickScore(options.length, misses),
    explore: predict ? undefined : (
      <WhyScene<Outcome>
        scene={scene}
        options={options.map((o) => ({
          label: o.props.children,
          correct: Boolean(o.props.correct),
          because: o.props.because,
          outcome: o.props.outcome as Outcome | undefined,
        }))}
      />
    ),
  });

  // The journey plays only for an answer given now: a block found already
  // answered shows how it ended.
  const [found] = React.useState(q.phase);
  const answeredNow = q.phase !== found || q.misses > 0;

  // Show me plays the right answer; anything else plays the answer given
  // (a wrong one of two stays on screen as its verdict lands).
  const played =
    q.phase === "answering"
      ? null
      : q.phase === "revealed" && (q.shown || q.answer === null)
        ? options[rightAt]
        : q.answer === null
          ? null
          : options[q.answer];
  const shown =
    played ?? (block.settled ? (options[rightAt] ?? options[0]) : null);
  const outcome = shown
    ? ((shown.props.outcome as Outcome | undefined) ?? fallbackOutcome ?? null)
    : null;

  const stateOf = (i: number): AnswerState => {
    const picked = q.answer === i;
    if (predict) return picked ? "picked" : "idle";
    if (q.wrongShown && picked && i !== rightAt) return "wrong";
    if (q.showAnswer && i === rightAt) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(i) ? "ruled" : "idle";
  };

  // While the learner decides, the scene says it is their turn.
  const ask: SceneAsk | null =
    block.active && !block.settled && q.phase === "answering" && !waiting
      ? {
          text:
            q.answer !== null
              ? predict
                ? "Now lock it in below"
                : "Now tap Check below"
              : predict
                ? "What happens next? Pick below"
                : "Your call: pick below",
          point: "down",
        }
      : null;

  // Answered, and still the step in play: the scene replays its lesson
  // and nudges the learner on.
  const done =
    block.active &&
    (q.phase === "right" || q.phase === "wrong" || q.phase === "revealed");

  return (
    <div className="flex flex-col gap-4">
      <SceneMomentContext value={live ? seen.reached : null}>
        <SceneShownContext value={gate.reportShown}>
          <WatchGateContext value={gate.report}>
            <SceneDoneContext.Provider value={done}>
              <SceneAskContext.Provider value={ask}>
                {scene({
                  outcome,
                  // One run per Check: the verdict landing does not restart it.
                  run: `${q.phase === "answering" ? "idle" : "play"}-${q.checks}`,
                  finished: outcome !== null && !(played && answeredNow),
                })}
              </SceneAskContext.Provider>
            </SceneDoneContext.Provider>
          </WatchGateContext>
        </SceneShownContext>
      </SceneMomentContext>
      <Prompt>{prompt}</Prompt>
      <GatedAnswers open={!waiting} reason={gate.reason ?? undefined}>
        <div role="group" className="flex flex-col gap-3">
          {order.map((i) => (
            <AnswerButton
              key={i}
              state={stateOf(i)}
              disabled={q.locked}
              onClick={() => q.setAnswer(i)}
            >
              {options[i]?.props.children}
            </AnswerButton>
          ))}
        </div>
      </GatedAnswers>
    </div>
  );
}
