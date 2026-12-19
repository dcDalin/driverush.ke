import { Icon } from "@workspace/ui/components/icons/icon";
import { CloseIcon, PlusIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import { Label } from "@workspace/ui/components/ui/label";
import { Progress } from "@workspace/ui/components/ui/progress";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { z } from "zod";

import { useClass } from "~/lib/class/store";

import { PollResults } from "../poll-results";

/** A poll as the host writes it (docs/live/classroom.md, Polls). */
const PollFormSchema = z.object({
  question: z.string().trim().min(3, "Ask a question").max(140),
  options: z
    .array(z.string().trim().min(1, "Fill in every answer").max(60))
    .min(2)
    .max(4),
  correct: z.number().int().min(0).max(3).nullable(),
});

/** Questions instructors ask often, to start from. */
const STARTERS = [
  {
    question: "Who goes first here?",
    options: ["The red car", "The blue car"],
    correct: null,
  },
  {
    question: "Which lane for the third exit?",
    options: ["Lane 1", "Lane 2", "Lane 3"],
    correct: 2,
  },
  {
    question: "Was that drive a pass?",
    options: ["Yes", "No"],
    correct: null,
  },
];

/**
 * Asking the class: write a question with two to four answers (and which
 * is right, if one is), watch the answers come in, then close it and show
 * everyone the result.
 */
export function PollPanel() {
  const poll = useClass((s) => s.room.poll);
  const send = useClass((s) => s.send);
  if (!poll) return <PollBuilder />;
  const answered = poll.of ? Math.round((poll.answered / poll.of) * 100) : 0;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto">
      <div className="flex items-center gap-2">
        <Badge variant={poll.state === "open" ? "green" : "default"}>
          {poll.state === "open"
            ? "Open"
            : poll.state === "closed"
              ? "Closed"
              : "Shown to everyone"}
        </Badge>
        <span className="text-xs text-ink-3">
          {poll.answered} of {poll.of} answered
        </span>
      </div>
      <p className="font-display text-lg leading-snug font-semibold text-ink">
        {poll.question}
      </p>
      <Progress value={answered} className="h-1.5" aria-label="Answered" />
      <PollResults poll={poll} showCorrect />
      <div className="mt-auto flex flex-wrap gap-2 pt-2">
        {poll.state === "open" ? (
          <Button
            variant="ink"
            onClick={() => send({ type: "poll.close", pollId: poll.id })}
          >
            Close it
          </Button>
        ) : null}
        {poll.state !== "revealed" ? (
          <Button
            variant="rush"
            onClick={() => send({ type: "poll.reveal", pollId: poll.id })}
          >
            Show everyone
          </Button>
        ) : null}
        <Button variant="paper" onClick={() => send({ type: "poll.clear" })}>
          {poll.state === "revealed" ? "New poll" : "Take it down"}
        </Button>
      </div>
    </div>
  );
}

function PollBuilder() {
  const send = useClass((s) => s.send);
  const [kind, setKind] = useState<"choice" | "yes-no">("choice");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [correct, setCorrect] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answers = kind === "yes-no" ? ["Yes", "No"] : options;

  const start = () => {
    const parsed = PollFormSchema.safeParse({
      question,
      options: answers,
      correct,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the poll");
      return;
    }
    send({ type: "poll.start", kind, ...parsed.data });
    setError(null);
  };

  return (
    <form
      className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto"
      onSubmit={(e) => {
        e.preventDefault();
        start();
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        {STARTERS.map((s) => (
          <button
            key={s.question}
            type="button"
            className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-ink-2 hover:bg-paper-2"
            onClick={() => {
              const yesNo = s.options.join() === "Yes,No";
              setKind(yesNo ? "yes-no" : "choice");
              setQuestion(s.question);
              if (!yesNo) setOptions(s.options);
              setCorrect(s.correct);
            }}
          >
            {s.question}
          </button>
        ))}
      </div>
      <ToggleGroup
        type="single"
        value={kind}
        onValueChange={(value) => {
          if (!value) return;
          setKind(value as "choice" | "yes-no");
          setCorrect(null);
        }}
        className="w-full"
        aria-label="Kind of poll"
      >
        <ToggleGroupItem value="choice" className="flex-1">
          Choose an answer
        </ToggleGroupItem>
        <ToggleGroupItem value="yes-no" className="flex-1">
          Yes or no
        </ToggleGroupItem>
      </ToggleGroup>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="poll-question">Question</Label>
        <Input
          id="poll-question"
          value={question}
          maxLength={140}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Who goes first at this roundabout?"
        />
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-ink">
          Answers{" "}
          <span className="font-normal text-ink-3">
            (tap the circle by the right one, if there is one)
          </span>
        </legend>
        {answers.map((option, i) => (
          <div key={i} className="flex items-center gap-2">
            <button
              type="button"
              role="radio"
              aria-checked={correct === i}
              aria-label={`Answer ${i + 1} is right`}
              onClick={() => setCorrect(correct === i ? null : i)}
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border-2",
                correct === i
                  ? "border-kenya-green bg-kenya-green"
                  : "border-line",
              )}
            >
              {correct === i ? (
                <span className="size-2 rounded-full bg-paper" />
              ) : null}
            </button>
            <Input
              value={option}
              maxLength={60}
              disabled={kind === "yes-no"}
              onChange={(e) =>
                setOptions((list) =>
                  list.map((o, j) => (j === i ? e.target.value : o)),
                )
              }
              placeholder={`Answer ${i + 1}`}
              aria-label={`Answer ${i + 1}`}
            />
            {kind === "choice" && options.length > 2 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0"
                aria-label={`Take answer ${i + 1} out`}
                onClick={() => {
                  setOptions((list) => list.filter((_, j) => j !== i));
                  setCorrect(null);
                }}
              >
                <Icon icon={CloseIcon} size={16} />
              </Button>
            ) : null}
          </div>
        ))}
        {kind === "choice" && options.length < 4 ? (
          <Button
            type="button"
            variant="quiet"
            size="sm"
            className="self-start"
            onClick={() => setOptions((list) => [...list, ""])}
          >
            <Icon icon={PlusIcon} size={14} />
            Another answer
          </Button>
        ) : null}
      </fieldset>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="rush" className="mt-auto">
        Ask the class
      </Button>
    </form>
  );
}
