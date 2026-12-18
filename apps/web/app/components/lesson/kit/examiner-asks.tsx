/**
 * `<ExaminerAsks answer="..." why="...">A question</ExaminerAsks>`: the
 * oral test, practised. Today's NTSA theory test is an examiner asking
 * questions aloud (the Highway Code and the model town board), so the
 * learner answers out loud first, then turns the card and says honestly
 * whether they had it. Self-rated: a miss is neutral and goes to review,
 * and the card never counts toward stars or a road test.
 */
import * as React from "react";

import { trueFalseScore } from "~/lib/lesson/score";

import { type Footer, useBlock } from "../lesson-runtime";
import { AnswerButton, type AnswerState, Prompt } from "./parts";
import { richText } from "./rich";
import { useQuestion } from "./use-question";

type Rating = "had" | "missed";

export function ExaminerAsks({
  answer,
  why,
  children,
}: {
  id: string;
  /** What a good answer says, in a sentence or a short list. */
  answer: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [turned, setTurned] = React.useState(block.settled);
  // Not turned: the bar's one button turns the card. Turned: the two
  // ratings are the answer, so the bar waits on them.
  const answeringFooter = React.useMemo<Footer>(
    () =>
      turned
        ? { tone: "neutral" }
        : {
            tone: "neutral",
            primary: {
              label: "Show the answer",
              onClick: () => setTurned(true),
            },
          },
    [turned],
  );
  const q = useQuestion<Rating>({
    block,
    why,
    choices: 2,
    selfRated: true,
    answeringFooter,
    ready: (a) => a !== null,
    judge: (rating) => ({
      right: rating === "had",
      message:
        rating === "had"
          ? "Say it the same way on the day."
          : "Say it out loud once more now. It comes back in your review.",
    }),
    score: trueFalseScore,
  });

  const stateOf = (rating: Rating): AnswerState =>
    q.answer === rating ? "picked" : "idle";

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
        The examiner asks
      </p>
      <Prompt>{children}</Prompt>
      {turned || block.preview ? (
        <>
          <div className="lt-text rounded-soft border border-line bg-state-done-soft p-4 leading-snug">
            {richText(answer, true)}
          </div>
          <p className="m-0 text-[14px] text-ink-2">
            Did you have it? Be honest: a miss only brings it back in review.
          </p>
          <div role="group" className="grid grid-cols-2 gap-3">
            {(["had", "missed"] as const).map((rating) => (
              <AnswerButton
                key={rating}
                state={stateOf(rating)}
                disabled={q.locked}
                onClick={() => q.submit(rating)}
                className="justify-center text-center"
              >
                {rating === "had" ? "I had it" : "I missed it"}
              </AnswerButton>
            ))}
          </div>
        </>
      ) : (
        <p className="m-0 text-[14px] text-ink-2">
          Answer out loud, as you would to the examiner. Then show the answer.
        </p>
      )}
    </div>
  );
}
