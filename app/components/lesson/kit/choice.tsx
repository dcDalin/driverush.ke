/**
 * `<Choice>`: pick one answer (or several, `multiple`). Every wrong option
 * carries its own `because`, the line shown when it is picked; the right
 * one's `because`, if any, is shown when it is picked. `predict` makes it an
 * unscored guess before the teaching.
 *
 *     <Choice id="worn-tyres" why="...">
 *       Your tyres are worn. What happens to your stopping distance?
 *       <Option correct>It gets longer</Option>
 *       <Option because="...">It stays the same</Option>
 *     </Choice>
 */
import * as React from "react";

import { pickScore } from "~/lib/lesson/score";

import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import {
  AnswerButton,
  type AnswerState,
  partsOf,
  Prompt,
  promptOf,
  seededShuffle,
  useKeepRightPicks,
} from "./parts";
import { useQuestion } from "./use-question";

type OptionProps = {
  correct?: boolean;
  /** In a scene, what the car does if this is picked. */
  outcome?: string;
  because?: string;
  children?: React.ReactNode;
};

/** One answer of a `<Choice>` (read by the Choice, renders nothing itself). */
export function Option(_: OptionProps) {
  return null;
}

export function Choice({
  why,
  predict,
  multiple,
  columns,
  children,
}: {
  id: string;
  why?: string;
  predict?: boolean;
  multiple?: boolean;
  /** Two answers a row, for short answers or pictures. */
  columns?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const options = partsOf(children, Option);
  const prompt = promptOf(children, [Option]);
  const right = options.flatMap((o, i) => (o.props.correct ? [i] : []));
  // Shown in a mixed order (the same on every phone), so the right answer
  // is not always where the lesson's writer put it. A guess keeps the
  // written order ("Yes", "No", "Not sure"). Answers are saved by the
  // option's place in the lesson, so the mix never changes what was picked.
  const order = React.useMemo(() => {
    const written = Array.from({ length: options.length }, (_, i) => i);
    return predict ? written : seededShuffle(written, block.id);
  }, [options.length, predict, block.id]);

  const q = useQuestion<number[]>({
    block,
    predict,
    why,
    // Two options and one answer: a wrong pick shows the right one at once.
    choices: multiple ? options.length + 1 : options.length,
    ready: (a) => (a?.length ?? 0) > 0,
    judge: (picked) => {
      if (predict) {
        return { right: true, message: options[picked[0] ?? 0]?.props.because };
      }
      const wrong = picked.find((i) => !options[i]?.props.correct);
      if (wrong !== undefined) {
        return { right: false, message: options[wrong]?.props.because };
      }
      if (picked.length < right.length) {
        const left = right.length - picked.length;
        return {
          right: false,
          message:
            picked.length === 0
              ? "There's more than one right answer."
              : `Those are right, but you've missed ${left === 1 ? "one" : left}. Look again.`,
        };
      }
      return { right: true, message: options[picked[0] ?? 0]?.props.because };
    },
    score: (misses) => pickScore(options.length, misses),
    reveal: right.length > 1 ? "These are the right answers." : undefined,
    explore: predict ? undefined : (
      <WhyAnswers
        answers={options.map((o) => ({
          label: o.props.children,
          correct: Boolean(o.props.correct),
          because: o.props.because,
        }))}
      />
    ),
  });

  useKeepRightPicks(
    q,
    (i) => Boolean(options[i]?.props.correct),
    Boolean(multiple) && !predict,
  );

  const picked = q.answer ?? [];
  const toggle = (i: number) => {
    if (multiple) {
      q.setAnswer(
        picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i],
      );
    } else {
      q.setAnswer([i]);
    }
  };

  const ruled = new Set(q.missed.flat());
  const stateOf = (i: number, correct: boolean): AnswerState => {
    const isPicked = picked.includes(i);
    if (predict) return isPicked ? "picked" : "idle";
    if (q.wrongShown && isPicked && !correct) return "wrong";
    if (q.showAnswer && correct) return isPicked ? "right" : "missed";
    if (isPicked) return "picked";
    return ruled.has(i) && !correct ? "ruled" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      {multiple && !q.locked ? (
        <p className="m-0 text-[14px] font-semibold text-ink-2">
          Pick every one that fits.
        </p>
      ) : null}
      <div
        role="group"
        className={columns ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3"}
      >
        {order.map((i) => {
          const o = options[i];
          if (!o) return null;
          return (
            <AnswerButton
              key={i}
              state={stateOf(i, Boolean(o.props.correct))}
              disabled={q.locked || !block.active}
              onClick={() => toggle(i)}
            >
              {o.props.children}
            </AnswerButton>
          );
        })}
      </div>
    </div>
  );
}
