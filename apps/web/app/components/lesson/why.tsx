/**
 * What the "Why?" sheet holds. An explanation that is only read is soon
 * forgotten; one the learner pokes at is not. So beside the words and where
 * they come from, the sheet lets the learner try the answers they did not
 * give: tap any answer of a question to see its reason, or play the other
 * ending of a scene ("what if I had..."). Nothing in the sheet is scored.
 *
 * A block builds its sheet with `whyWith(text, <WhyAnswers ... />)` and
 * hands it to the player as the footer's `why`.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon, CloseIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { useFeel } from "./feel";
import { useRevealRef } from "./glide";
import { richText } from "./kit/rich";

/** "(handbook, p. 42)" in an explanation: shown as its source instead. */
const CITED = /\s*\((?:handbook, )?(pp?\. ?[\d, -]+)\)/;

/**
 * Where an explanation's words come from, in brackets that open with the
 * source: the handbook, the Act or its Rules, first-aid guidance. One level
 * of brackets may nest inside ("r. 73(4)"). Brackets that say something
 * else first ("(not carried KSh 2,000; Traffic Act, ...)") stay in the words.
 */
const SOURCE =
  /\s*\(((?:handbook|Traffic|Minor Offences|Driving Licences|Drink-Driving|Speed Limits|Kenya Red Cross|Resuscitation|ILCOR|NTSA)(?:[^()]|\([^()]*\))*)\)/gi;

/**
 * An explanation split into its words and its sources, so the words read
 * as a reason and the sources sit under them in small print.
 */
export function explanationParts(text: string): {
  words: string;
  sources: string[];
} {
  const sources: string[] = [];
  const words = text
    .replace(SOURCE, (_, inner: string) => {
      const source = inner.trim();
      if (!sources.includes(source)) sources.push(source);
      return "";
    })
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { words, sources };
}

/** A settled question's explanation, under it on the page (not a sheet). */
export function Explanation({ text }: { text: string }) {
  const { words, sources } = explanationParts(text);
  // Shown once answered: brought into view over the bar.
  const reveal = useRevealRef<HTMLDivElement>(text);
  if (!words) return null;
  return (
    <div
      ref={reveal}
      className="dr-rise mt-4 rounded-soft border border-line bg-paper-2 px-4 py-3"
    >
      <p className="m-0 text-[12.5px] font-bold tracking-wide text-ink-2 uppercase">
        Why
      </p>
      <p className="m-0 mt-1 text-[16px] leading-relaxed text-ink">
        {said(words)}
      </p>
      {sources.length > 0 ? (
        <p className="m-0 mt-2 text-[12.5px] leading-snug text-ink-2">
          Source: {sources.join("; ")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A number and its unit never split over two lines ("30 m", "50 km/h",
 * "4 seconds"): a no-break space between them, in plain text.
 */
const UNIT =
  /(\d) (m|km|km\/h|s|kg|seconds?|metres?|minutes?|hours?|cars?|steps?)(?=[\s.,;:!?)]|$)/g;

export function keepUnits<T>(text: T): T {
  return (
    typeof text === "string" ? text.replace(UNIT, "$1\u00a0$2") : text
  ) as T;
}

/**
 * Feedback as the lessons set it (`kit/rich.tsx`): what you must not do,
 * limits, numbers with their units, and an author's `**marks**`, from an
 * attribute's plain text. Anything already drawn passes as it is.
 */
export function said(text: React.ReactNode): React.ReactNode {
  return typeof text === "string" ? richText(keepUnits(text), true) : text;
}

export function WhyBody({
  text,
  children,
}: {
  text?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const cited = typeof text === "string" ? CITED.exec(text) : null;
  const words = said(
    typeof text === "string" && cited ? text.replace(cited[0], "") : text,
  );
  return (
    <div className="flex flex-col gap-4">
      {words ? <p className="m-0">{words}</p> : null}
      {cited ? (
        <p className="m-0 text-[13.5px] leading-snug text-ink-2">
          From the NTSA Learner Driver Handbook, {cited[1]}.
        </p>
      ) : null}
      {children}
    </div>
  );
}

/** The sheet for a block: its words, and something to try if it has any. */
export function whyWith(
  text: React.ReactNode,
  more?: React.ReactNode,
): React.ReactNode {
  if (!text && !more) return undefined;
  return <WhyBody text={text}>{more}</WhyBody>;
}

export type WhyAnswer = {
  label: React.ReactNode;
  correct: boolean;
  /** Why it is wrong (or, for the right one, why it is right). */
  because?: React.ReactNode;
};

/**
 * Every answer of the question, to tap: each opens to say why it is right
 * or wrong. Done after the question is answered, so it gives nothing away.
 */
export function WhyAnswers({
  answers,
  title = "Choose any answer to see why.",
}: {
  answers: readonly WhyAnswer[];
  title?: string;
}) {
  const feel = useFeel();
  const [open, setOpen] = React.useState<number[]>([]);
  if (answers.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-4">
      <p className="m-0 text-[14px] font-bold text-ink">{title}</p>
      {answers.map((answer, i) => {
        const shown = open.includes(i);
        return (
          <Button
            key={i}
            type="button"
            variant="paper"
            aria-expanded={shown}
            onClick={() => {
              feel("tap");
              setOpen((all) =>
                shown ? all.filter((o) => o !== i) : [...all, i],
              );
            }}
            className={cn(
              "lesson-press h-auto min-h-12 w-full flex-col items-stretch gap-1 border-2 px-3.5 py-2.5 text-left text-[15px] leading-snug font-semibold whitespace-normal",
              shown &&
                (answer.correct
                  ? "border-success-line bg-success-soft text-success-strong"
                  : "border-danger-line bg-danger-soft text-danger-strong"),
            )}
          >
            <span className="flex items-start gap-2">
              <span className="min-w-0 flex-1">{answer.label}</span>
              {shown ? (
                <Icon
                  icon={answer.correct ? CheckIcon : CloseIcon}
                  size={17}
                  className="mt-0.5 shrink-0"
                />
              ) : null}
            </span>
            {shown ? (
              <span className="dr-rise text-[14.5px] font-normal">
                {said(answer.because) ??
                  (answer.correct
                    ? "This is the right answer."
                    : "Not this one.")}
              </span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}

/**
 * A scene's other endings: pick what the driver does and watch it play,
 * each with its reason. "What if I had..." is the question a wrong answer
 * (and a right one) leaves behind.
 */
export function WhyScene<Outcome extends string>({
  options,
  scene,
}: {
  options: readonly (WhyAnswer & { outcome: Outcome | undefined })[];
  scene: (play: {
    outcome: Outcome | null;
    run: string;
    finished: boolean;
  }) => React.ReactNode;
}) {
  const feel = useFeel();
  const [picked, setPicked] = React.useState<number | null>(null);
  const [run, setRun] = React.useState(0);
  const option = picked === null ? undefined : options[picked];
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="m-0 text-[14px] font-bold text-ink">
        What if? Pick one and watch.
      </p>
      {scene({
        outcome: option?.outcome ?? null,
        run: `why-${run}`,
        finished: false,
      })}
      <div role="group" className="flex flex-col gap-2">
        {options.map((o, i) => (
          <Button
            key={i}
            type="button"
            variant="paper"
            aria-pressed={picked === i}
            onClick={() => {
              feel("tap");
              setPicked(i);
              setRun((r) => r + 1);
            }}
            className={cn(
              "lesson-press h-auto min-h-12 w-full justify-start border-2 px-3.5 py-2.5 text-left text-[15px] leading-snug font-semibold whitespace-normal",
              picked === i &&
                (o.correct
                  ? "border-success-line bg-success-soft text-success-strong"
                  : "border-danger-line bg-danger-soft text-danger-strong"),
            )}
          >
            {o.label}
          </Button>
        ))}
      </div>
      {option ? (
        <p key={run} className="dr-rise m-0 text-[15px] leading-snug text-ink">
          {said(option.because) ??
            (option.correct ? "This is the right answer." : "Not this one.")}
        </p>
      ) : null}
    </div>
  );
}
