/**
 * `<TypeIn>`: the learner types a short answer into letter boxes, one box a
 * letter (Gonasi's fill-in-the-blank). Case and the spaces round it do not
 * count; `also` lists other answers taken (comma separated). A number
 * brings up the number pad. On Check the wrong letters turn red; Try again
 * keeps the letters already right in their places (Gonasi locks them), and
 * an answer already tried cannot be checked again. 25 off for each miss.
 *
 *     <TypeIn id="town-limit" answer="50" also="fifty" unit="km/h"
 *       why="..." hint="..." skills="speed-limits">
 *       What is the speed limit in a town, unless a sign says otherwise?
 *     </TypeIn>
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CloseIcon } from "@workspace/ui/components/icons/icons";
import { Input } from "@workspace/ui/components/ui/input";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { typeInScore } from "~/lib/lesson/score";
import {
  fillBoxes,
  GAP,
  keptLetters,
  keyboardFor,
  letterMarks,
  normaliseTyped,
  numberHint,
  typedRight,
} from "~/lib/lesson/type-in";

import { useRevealRef } from "../glide";
import { useBlock } from "../lesson-runtime";
import { Prompt } from "./parts";
import { useQuestion } from "./use-question";

export function TypeIn({
  answer,
  also,
  unit,
  why,
  predict,
  children,
}: {
  id: string;
  /** The answer, as it should read (at most 12 characters). */
  answer: string;
  /** Other answers taken, comma separated ("fifty"). */
  also?: string;
  /** Shown after the boxes ("km/h", "m"). */
  unit?: string;
  why?: string;
  /** "Show a hint" (read by the lesson's frame). */
  hint?: string;
  predict?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const input = React.useRef<HTMLInputElement>(null);
  const [focused, setFocused] = React.useState(false);
  const longest = Math.max(
    answer.trim().length,
    ...(also ? also.split(",").map((a) => a.trim().length) : []),
  );

  // Answers checked and found wrong, as compared: the last render's, read
  // by \`ready\` (a list that changes only while Try again is on screen).
  const triedBefore = React.useRef<string[]>([]);
  const q = useQuestion<string>({
    block,
    why,
    predict,
    // An answer already tried is not checked again.
    ready: (a) =>
      a !== null &&
      !a.includes(GAP) &&
      normaliseTyped(a).length > 0 &&
      !triedBefore.current.includes(normaliseTyped(a)),
    judge: (typed) => {
      if (typedRight(typed, answer, also)) {
        return { right: true };
      }
      const high = numberHint(typed, answer);
      return {
        right: false,
        message: high
          ? `${typed.trim()} is ${high}.`
          : "The letters in red are not right yet.",
      };
    },
    score: typeInScore,
    reveal: (
      <>
        It is <strong>{answer.trim()}</strong>
        {unit ? ` ${unit}` : ""}.
      </>
    ),
  });

  const tried = q.missed.map(normaliseTyped);
  React.useLayoutEffect(() => {
    triedBefore.current = tried;
  });

  // Try again: the letters already right stay in their boxes, the rest is
  // typed again round them.
  const boxes = answer.trim().length;
  const kept = React.useMemo(
    () => (q.phase === "answering" ? keptLetters(q.missed, answer) : {}),
    [q.phase, q.missed, answer],
  );
  const { phase, answer: typed, setAnswer } = q;
  const lastMissed = q.missed.at(-1);
  React.useEffect(() => {
    if (phase !== "answering" || typed !== null || !lastMissed) return;
    setAnswer(fillBoxes("", keptLetters([lastMissed], answer), boxes));
    input.current?.focus({ preventScroll: true });
    // Once per Try again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, typed, lastMissed]);

  const text = typed ?? "";
  // What the field holds: the boxes' letters that are not kept.
  const free = [...text]
    .filter((ch, i) => ch !== GAP && kept[i] === undefined)
    .join("");
  const freeRoom = longest - Object.keys(kept).length;
  const right = q.phase === "right" || (q.showAnswer && !q.wrongShown);
  // Shown: the answer itself once revealed (or in a preview).
  const shown =
    q.showAnswer && (q.phase !== "right" || text === "") ? answer.trim() : text;
  const cells = Math.max(boxes, shown.length, 1);
  const marks = q.wrongShown ? letterMarks(text, answer) : [];
  const repeat =
    !q.locked &&
    !text.includes(GAP) &&
    text.trim() !== "" &&
    tried.includes(normaliseTyped(text));
  const reasonRef = useRevealRef<HTMLParagraphElement>(q.misses);
  // The box the next letter goes in.
  const next = (() => {
    for (let i = 0; i < cells; i += 1) {
      if (kept[i] === undefined && (text[i] === undefined || text[i] === GAP))
        return i;
    }
    return cells - 1;
  })();

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="flex flex-col items-center gap-2">
        <div className="flex max-w-full items-center justify-center gap-2">
          <div
            className={cn(
              "relative grid gap-1.5",
              q.wrongShown && q.phase === "wrong" && "dr-shake",
            )}
            style={{
              gridTemplateColumns: `repeat(${cells}, minmax(0, 2.6rem))`,
            }}
          >
            {Array.from({ length: cells }, (_, i) => {
              const raw = shown[i] ?? "";
              const ch = raw === GAP ? "" : raw;
              const space = ch === " ";
              const mark = marks[i];
              const lock = !q.locked && kept[i] !== undefined;
              const caret = focused && !q.locked && i === next;
              const good = right || (q.showAnswer && !q.wrongShown);
              return (
                <span
                  key={i}
                  aria-hidden
                  className={cn(
                    "lt-prompt grid aspect-[4/5] min-w-0 place-items-center rounded-soft border-2 font-bold uppercase tabular-nums transition-colors duration-150",
                    space
                      ? "border-transparent"
                      : "border-line bg-tile lip-tile",
                    ch && !space && !q.locked && "border-state-now",
                    caret && "border-state-now ring-4 ring-state-now/15",
                    (mark === "right" || lock || (good && ch)) &&
                      "border-success-line bg-tile-right text-success-strong lip-tile-right",
                    mark === "wrong" &&
                      "border-danger-line bg-tile-wrong text-danger-strong lip-tile-wrong",
                    q.showAnswer &&
                      q.wrongShown &&
                      "border-dashed border-success-line bg-tile text-success-strong",
                  )}
                >
                  {space ? "" : ch}
                </span>
              );
            })}
            {/* One real field over the boxes: a tap anywhere on them types,
                the phone's own keyboard (the number pad for a number), paste
                and backspace all work as in any field. */}
            <Input
              ref={input}
              value={free}
              disabled={q.locked}
              inputMode={keyboardFor(answer)}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              maxLength={freeRoom}
              aria-label={`Your answer${unit ? `, in ${unit}` : ""}`}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) =>
                q.setAnswer(
                  fillBoxes(e.target.value.slice(0, freeRoom), kept, boxes),
                )
              }
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (!text.includes(GAP) && text.trim() !== "" && !repeat)
                  q.submit(text);
              }}
              className="absolute inset-0 h-full cursor-text border-0 bg-transparent p-0 text-transparent caret-transparent shadow-none selection:bg-transparent focus-visible:ring-0 disabled:cursor-default"
            />
          </div>
          {unit ? (
            <span className="lt-body font-bold text-ink-2">{unit}</span>
          ) : null}
        </div>
        {!q.locked && text === "" && !focused ? (
          <p className="lt-small m-0 text-ink-2">Tap the boxes to type.</p>
        ) : null}
        {repeat ? (
          <p className="lt-small m-0 font-semibold text-danger-strong">
            You tried that one already.
          </p>
        ) : null}
      </div>
      {tried.length > 0 ? (
        <p
          ref={reasonRef}
          className="lt-small m-0 flex flex-wrap items-center justify-center gap-1.5 text-ink-2"
        >
          Tried:
          {q.missed.map((m, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1 rounded-sm border border-danger-line/60 px-1.5 py-0.5 font-semibold text-ink-2 line-through decoration-danger-line"
            >
              <Icon icon={CloseIcon} size={12} className="text-danger-strong" />
              {m.trim()}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}
