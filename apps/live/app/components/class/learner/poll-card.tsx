import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChartIcon,
  CheckIcon,
  ChevronDownIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";

import { useClass } from "~/lib/class/store";

import { PollResults } from "../poll-results";

/**
 * The instructor's question, over the board (docs/live/classroom.md,
 * Polls): big answers to tap (changeable until it closes), then the
 * result once it is shown. It folds away to a chip and comes back by
 * itself when the result arrives.
 */
export function PollCard({ className }: { className?: string }) {
  const poll = useClass((s) => s.room.poll);
  const mine = useClass((s) =>
    s.myAnswer && s.myAnswer.pollId === s.room.poll?.id
      ? s.myAnswer.answer
      : null,
  );
  const send = useClass((s) => s.send);
  const [folded, setFolded] = useState(false);

  // A new poll, or its result, opens the card again.
  useEffect(() => {
    setFolded(false);
  }, [poll?.id, poll?.state]);

  if (!poll) return null;

  if (folded) {
    return (
      <Button
        variant="paper"
        size="sm"
        className={cn("rounded-full shadow-lg", className)}
        onClick={() => setFolded(false)}
      >
        <Icon icon={ChartIcon} />
        {poll.state === "open" && mine === null
          ? "Answer the poll"
          : "The poll"}
      </Button>
    );
  }

  const right = poll.correct !== null && mine !== null && mine === poll.correct;

  return (
    <section
      aria-label="Poll"
      className={cn(
        "w-full max-w-md animate-in rounded-3xl bg-surface p-4 shadow-2xl duration-300 fade-in slide-in-from-bottom-4",
        className,
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-3 uppercase">
          <Icon icon={ChartIcon} size={14} />
          {poll.state === "open"
            ? "Poll"
            : poll.state === "closed"
              ? "Poll closed"
              : "The result"}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto size-8"
          aria-label="Fold the poll away"
          onClick={() => setFolded(true)}
        >
          <Icon icon={ChevronDownIcon} size={18} />
        </Button>
      </div>
      <p className="mb-3 font-display text-lg leading-snug font-semibold text-ink">
        {poll.question}
      </p>
      {poll.state === "revealed" ? (
        <>
          <PollResults poll={poll} mine={mine} showCorrect />
          {poll.correct !== null && mine !== null ? (
            <p
              className={cn(
                "mt-3 text-sm font-semibold",
                right ? "text-kenya-green" : "text-ink-2",
              )}
            >
              {right
                ? "You got it right."
                : `The answer: ${poll.options[poll.correct]}.`}
            </p>
          ) : null}
        </>
      ) : (
        <>
          <div
            className={cn(
              "grid gap-2",
              poll.options.length === 2 ? "grid-cols-2" : "grid-cols-1",
            )}
            role="radiogroup"
            aria-label={poll.question}
          >
            {poll.options.map((option, i) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={mine === i}
                disabled={poll.state !== "open"}
                onClick={() =>
                  send({ type: "poll.answer", pollId: poll.id, answer: i })
                }
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-2xl border-2 px-4 py-2.5 text-left font-semibold transition-colors disabled:opacity-60",
                  mine === i
                    ? "border-ink bg-ink text-paper"
                    : "border-line bg-surface text-ink hover:border-ink-3",
                )}
              >
                {mine === i ? <Icon icon={CheckIcon} size={18} /> : null}
                {option}
              </button>
            ))}
          </div>
          <p className="mt-2.5 text-xs text-ink-3">
            {poll.state === "closed"
              ? "Waiting for your instructor to show the answer."
              : mine === null
                ? "Tap your answer. Only your instructor sees who chose what."
                : "Answered. You can change it until the poll closes."}
          </p>
        </>
      )}
    </section>
  );
}
