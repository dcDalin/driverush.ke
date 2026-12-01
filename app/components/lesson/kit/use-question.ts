/**
 * The life of a question, for every block that asks one (Gonasi's
 * interaction model): the learner answers, Check; right, the feedback and
 * Continue; wrong, that answer's own feedback and Try again, and after two
 * misses Show me (scores 0, nobody gets stuck). "Why?" is in the bar from the
 * first Check on.
 *
 * A `predict` question is a guess before the teaching: any answer is fine,
 * its feedback says what happens, and it is not scored.
 */
import * as React from "react";

import { feel } from "../feel";
import type { BlockApi, Footer } from "../lesson-runtime";
import { whyWith } from "../why";

export type Verdict = { right: boolean; message?: React.ReactNode };

export type QuestionPhase = "answering" | "wrong" | "right" | "revealed";

export type QuestionState<A> = {
  answer: A | null;
  phase: QuestionPhase;
  misses: number;
  /** Every answer checked and found wrong, oldest first. */
  missed?: A[];
};

const EMPTY: never[] = [];

const PRAISE = ["Nice.", "That's it.", "Spot on.", "Yes.", "Exactly."];

function praiseFor(id: string): string {
  let n = 0;
  for (const ch of id) n = (n + ch.charCodeAt(0)) % PRAISE.length;
  return PRAISE[n] ?? "Nice.";
}

/** The sound and the buzz of a verdict, in the frame it is shown. */
export function cue(on: boolean, kind: "correct" | "wrong") {
  feel(kind === "correct" ? "right" : "wrong", on);
}

type QuestionOptions<A> = {
  block: BlockApi;
  /** Whether Check can be pressed. */
  ready: (answer: A | null) => boolean;
  judge: (answer: A) => Verdict;
  /** The score after this many misses. */
  score: (misses: number) => number;
  why?: React.ReactNode;
  predict?: boolean;
  /** What Show me says, beside the right answer now marked. */
  reveal?: React.ReactNode;
  /** Something to try in the "Why?" sheet, under the words (`why.tsx`). */
  explore?: React.ReactNode;
};

/** The "Why?" sheet of a question: its words, and what there is to try. */
function sheet<A>(o: QuestionOptions<A>): React.ReactNode {
  return whyWith(o.why, o.explore);
}

export function useQuestion<A>(options: QuestionOptions<A>) {
  const { block, predict = false } = options;
  const restored = block.savedState as QuestionState<A> | undefined;
  const [state, setState] = React.useState<QuestionState<A>>(
    () => restored ?? { answer: null, phase: "answering", misses: 0 },
  );

  // The latest of everything, so the handlers below never go stale and the
  // effects only run when what they show changes.
  const latest = React.useRef({ options, state });
  React.useLayoutEffect(() => {
    latest.current = { options, state };
  });

  const finish = React.useCallback(
    (
      next: QuestionState<A>,
      result: { score: number; revealed: boolean },
      feedback: Footer,
    ) => {
      setState(next);
      const { block: b } = latest.current.options;
      b.save(next);
      b.complete(
        {
          score: result.score,
          tries: next.misses + (result.revealed ? 0 : 1),
          revealed: result.revealed,
        },
        feedback,
      );
    },
    [],
  );

  const showMe = React.useCallback(() => {
    const { options: o, state: s } = latest.current;
    finish(
      { ...s, phase: "revealed" },
      { score: 0, revealed: true },
      {
        tone: "neutral",
        title: "Here it is.",
        message: o.reveal,
        why: sheet(o),
      },
    );
  }, [finish]);

  const retry = React.useCallback(() => {
    setState((s) => ({ ...s, phase: "answering", answer: null }));
  }, []);

  const check = React.useCallback(() => {
    const { options: o, state: s } = latest.current;
    if (s.answer === null || !o.ready(s.answer)) return;
    const verdict = o.judge(s.answer);
    if (o.predict) {
      finish(
        { ...s, phase: "right" },
        { score: 100, revealed: false },
        {
          tone: "neutral",
          title: "Let's see.",
          message: verdict.message,
          why: sheet(o),
        },
      );
      return;
    }
    if (verdict.right) {
      cue(o.block.sound, "correct");
      finish(
        { ...s, phase: "right" },
        { score: o.score(s.misses), revealed: false },
        {
          tone: "right",
          title: praiseFor(o.block.id),
          message: verdict.message,
          why: sheet(o),
        },
      );
      return;
    }
    cue(o.block.sound, "wrong");
    const next = {
      ...s,
      phase: "wrong" as const,
      misses: s.misses + 1,
      missed: [...(s.missed ?? []), s.answer],
    };
    setState(next);
    o.block.save(next);
  }, [finish]);

  const { active, setFooter } = block;
  const canCheck = options.ready(state.answer);

  // Answered but not recorded (the page closed between the two): record it
  // now, so the learner is never left with no way on.
  React.useEffect(() => {
    if (!active || block.result) return;
    const { options: o, state: s } = latest.current;
    if (s.phase === "right") {
      o.block.complete(
        {
          score: o.predict ? 100 : o.score(s.misses),
          tries: s.misses + 1,
          revealed: false,
        },
        { tone: o.predict ? "neutral" : "right", why: sheet(o) },
      );
    } else if (s.phase === "revealed") {
      o.block.complete(
        { score: 0, tries: s.misses, revealed: true },
        { tone: "neutral", why: sheet(o) },
      );
    }
    // Once, on the block becoming active with a finished draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // The bar while answering: one main button, Check.
  React.useEffect(() => {
    if (!active || state.phase !== "answering") return;
    setFooter({
      tone: "neutral",
      primary: {
        label: predict ? "Lock it in" : "Check",
        disabled: !canCheck,
        onClick: check,
      },
    });
  }, [active, state.phase, canCheck, predict, check, setFooter]);

  // After a miss: that answer's feedback, Try again, and Show me from two.
  React.useEffect(() => {
    if (!active || state.phase !== "wrong") return;
    const { options: o, state: s } = latest.current;
    setFooter({
      tone: "wrong",
      title: s.misses > 1 ? "Not this time." : "Not quite.",
      message: s.answer === null ? undefined : o.judge(s.answer).message,
      why: sheet(o),
      primary: { label: "Try again", onClick: retry },
      secondary:
        s.misses >= 2 ? { label: "Show me", onClick: showMe } : undefined,
    });
  }, [active, state.phase, state.misses, retry, showMe, setFooter]);

  const settled =
    block.settled || state.phase === "right" || state.phase === "revealed";

  return {
    answer: state.answer,
    setAnswer: React.useCallback(
      (answer: A | null) =>
        setState((s) => (s.phase === "answering" ? { ...s, answer } : s)),
      [],
    ),
    phase: state.phase,
    misses: state.misses,
    /**
     * Answers already tried and found wrong: as in Gonasi, they stay
     * crossed out when the learner tries again.
     */
    missed: state.missed ?? EMPTY,
    /** No answering now: right, shown, passed, or waiting on Try again. */
    locked: settled || state.phase === "wrong" || !active,
    /** Mark the right answer: once right or shown, passed, or in a preview. */
    showAnswer:
      block.preview ||
      block.settled ||
      state.phase === "right" ||
      state.phase === "revealed",
  };
}
