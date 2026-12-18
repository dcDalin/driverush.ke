/**
 * Questions with the answer tucked into a native `<details>`: readable with no
 * JavaScript and fully present in the server's HTML, so search engines see them too.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronDownIcon } from "@workspace/ui/components/icons/icons";

import { MDX } from "~/components/brand/mdx-components";
import {
  ALL_PRACTICE_QUESTIONS,
  PRACTICE_QUESTIONS,
  PRACTICE_TOPICS,
  type PracticeQuestion,
} from "~/data/ntsa-practice-questions";

export function PracticeQuestions({
  questions = PRACTICE_QUESTIONS,
  start = 1,
}: {
  questions?: readonly PracticeQuestion[];
  /** The number the first question shows. */
  start?: number;
}) {
  return (
    <ol className="m-0 my-8 grid list-none gap-4 p-0 font-sans">
      {questions.map((question, index) => (
        <li
          key={question.prompt}
          className="rounded-3xl border border-line bg-surface p-5 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-6"
        >
          <p className="m-0 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
            Question {start + index}
          </p>
          <p className="m-0 mt-2 font-display text-[18px] leading-snug font-semibold text-ink">
            {question.prompt}
          </p>
          <ul className="m-0 mt-4 grid list-none gap-2 p-0 text-[15.5px] leading-snug text-ink-2">
            {question.choices.map((choice, choiceIndex) => (
              <li key={choice} className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="grid size-6 shrink-0 place-items-center rounded-full bg-paper-2 text-[12px] font-semibold text-ink-3"
                >
                  {String.fromCharCode(65 + choiceIndex)}
                </span>
                <span className="pt-0.5">{choice}</span>
              </li>
            ))}
          </ul>
          {/* A native fold: the answer is in the server's HTML and opens
              without JavaScript. */}
          <details className="group mt-4">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full text-[14.5px] font-semibold text-rush outline-none focus-visible:underline [&::-webkit-details-marker]:hidden">
              Show the answer
              <Icon
                icon={ChevronDownIcon}
                size={16}
                className="transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="mt-1 rounded-2xl bg-paper-2 px-4 py-3.5">
              <p className="m-0 text-[15.5px] leading-relaxed text-ink">
                <strong className="font-semibold">
                  {String.fromCharCode(65 + question.answer)}:{" "}
                  {question.choices[question.answer]}.
                </strong>{" "}
                {question.why}
              </p>
              <p className="m-0 mt-2 text-[12.5px] leading-snug text-ink-3">
                Source: {question.source}
              </p>
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}

/** Every practice question, one section per topic, numbered straight through. */
export function PracticeQuestionBank() {
  let start = 1;
  return (
    <>
      {PRACTICE_TOPICS.map((topic) => {
        const questions = ALL_PRACTICE_QUESTIONS.filter(
          (question) => question.topic === topic.id,
        );
        const first = start;
        start += questions.length;
        return (
          <section key={topic.id} aria-labelledby={`t-${topic.id}`}>
            <MDX.h2 id={`t-${topic.id}`}>{topic.title}</MDX.h2>
            <PracticeQuestions questions={questions} start={first} />
          </section>
        );
      })}
    </>
  );
}

export const PRACTICE_QUESTION_COUNT = ALL_PRACTICE_QUESTIONS.length;
