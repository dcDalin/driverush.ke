/**
 * `<TrueFalse answer="false" why="...">A statement</TrueFalse>`: True or
 * False. `because` is the line shown with the answer, right or wrong.
 */
import type * as React from "react";

import { trueFalseScore } from "~/lib/lesson/score";

import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { AnswerButton, type AnswerState, Prompt } from "./parts";
import { useQuestion } from "./use-question";

export function TrueFalse({
  answer,
  why,
  because,
  children,
}: {
  id: string;
  answer: "true" | "false";
  why?: string;
  because?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const truth = answer === "true";
  const q = useQuestion<boolean>({
    block,
    why,
    // True or false: a wrong answer shows the right one at once.
    choices: 2,
    ready: (a) => a !== null,
    judge: (picked) => ({ right: picked === truth, message: because }),
    score: trueFalseScore,
    explore: (
      <WhyAnswers
        answers={[true, false].map((value) => ({
          label: value ? "True" : "False",
          correct: value === truth,
          because: value === truth ? undefined : because,
        }))}
      />
    ),
  });

  const stateOf = (value: boolean): AnswerState => {
    const picked = q.answer === value;
    if (q.wrongShown && picked && value !== truth) return "wrong";
    if (q.showAnswer && value === truth) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(value) ? "ruled" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
        True or false?
      </p>
      <Prompt>{children}</Prompt>
      <div role="group" className="grid grid-cols-2 gap-3">
        {[true, false].map((value) => (
          <AnswerButton
            key={String(value)}
            state={stateOf(value)}
            disabled={q.locked}
            onClick={() => q.setAnswer(value)}
            className="justify-center text-center"
          >
            {value ? "True" : "False"}
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}
