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

/**
 * `watching`: Check pressed and the scene is playing the answer out; the
 * verdict lands when it has (`revealAfter`).
 */
export type QuestionPhase =
  "answering" | "watching" | "wrong" | "right" | "revealed";

export type QuestionState<A> = {
  answer: A | null;
  phase: QuestionPhase;
  misses: number;
  /** Every answer checked and found wrong, oldest first. */
  missed?: A[];
  /** How many times Check was pressed: a scene plays each one out once. */
  checks?: number;
  /** The answer was shown by Show me (not by a wrong answer revealing it). */
  shown?: boolean;
};

const EMPTY: never[] = [];

// No "Yes." or "No.": after a False, or a "Brake" to "Is it too late?",
// either reads as the opposite of what was right.
const PRAISE = ["Nice.", "That's it.", "Spot on.", "Right.", "Exactly."];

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
  /**
   * A scene plays the answer out: the verdict waits this long (ms) after
   * Check, so the learner watches what happens before reading why. Or
   * worked out from the answer, when each answer's moment comes later. A
   * scene whose run is played live only knows its moment when it comes:
   * then a promise of the wait, settled when the scene has shown it.
   */
  revealAfter?: number | ((answer: A) => number | Promise<number>);
  /**
   * How many answers there are to pick from. With two (or a true/false),
   * a wrong answer shows the right one at once: a second try would be a
   * free pass, not a question.
   */
  choices?: number;
  /**
   * The learner marks themselves ("I had it"): the verdict is neutral
   * either way, no wrong sound, and a miss scores 0 so it goes to review.
   */
  selfRated?: boolean;
  /** The bar while answering, in place of Check (a card not yet turned). */
  answeringFooter?: Footer | null;
};

/** The "Why?" sheet of a question: its words, and what there is to try. */
function sheet<A>(o: QuestionOptions<A>): React.ReactNode {
  return whyWith(o.why, o.explore);
}

export function useQuestion<A>(options: QuestionOptions<A>) {
  const { block, predict = false } = options;
  const restored = block.savedState as QuestionState<A> | undefined;
  const [state, setState] = React.useState<QuestionState<A>>(() =>
    // Closed while a scene was playing the answer out: ask again.
    restored && restored.phase !== "watching"
      ? restored
      : { answer: null, phase: "answering", misses: restored?.misses ?? 0 },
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
      { ...s, phase: "revealed", shown: true },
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

  // The verdict waiting on a scene to play out (`revealAfter`).
  const pending = React.useRef(0);
  const waits = React.useRef(0);
  React.useEffect(
    () => () => {
      window.clearTimeout(pending.current);
      waits.current += 1;
    },
    [],
  );

  const land = React.useCallback(
    (s: QuestionState<A>, verdict: Verdict) => {
      const { options: o } = latest.current;
      if (o.selfRated) {
        finish(
          { ...s, phase: verdict.right ? "right" : "revealed" },
          { score: verdict.right ? 100 : 0, revealed: false },
          {
            tone: "neutral",
            title: verdict.right ? "Good." : "Fair enough.",
            message: verdict.message,
            why: sheet(o),
          },
        );
        return;
      }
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
            // A road test: the reasons wait for the end, right or wrong
            // (a Why? on right answers only would give the verdict away).
            why: o.block.test ? undefined : sheet(o),
          },
        );
        return;
      }
      cue(o.block.sound, "wrong");
      const missed = [
        ...(s.missed ?? []),
        ...(s.answer === null ? [] : [s.answer]),
      ];
      // A road test: one go. The answer stands, wrong; the right one is
      // marked, and the reasons wait for the end.
      if (o.block.test) {
        finish(
          { ...s, phase: "revealed", misses: s.misses + 1, missed },
          { score: 0, revealed: false },
          {
            tone: "wrong",
            title: "Not this time.",
            message: verdict.message,
          },
        );
        return;
      }
      // Two answers, or every answer but one tried: the one left is
      // right, so say so rather than offer a try that cannot be wrong.
      // One pick is a number, or a list of one (a `<Choice>`).
      const one = (a: unknown) =>
        typeof a === "number"
          ? a
          : Array.isArray(a) && a.length === 1 && typeof a[0] === "number"
            ? (a[0] as number)
            : null;
      const picks = missed.map(one);
      const tried = picks.every((p) => p !== null) ? new Set(picks).size : 0;
      const left = (o.choices ?? Number.POSITIVE_INFINITY) - tried;
      if ((o.choices ?? 3) <= 2 || left <= 1) {
        finish(
          { ...s, phase: "revealed", misses: s.misses + 1, missed },
          { score: o.score(s.misses + 1), revealed: true },
          {
            tone: "wrong",
            title: "Not quite.",
            message: verdict.message,
            why: sheet(o),
          },
        );
        return;
      }
      const next = {
        ...s,
        phase: "wrong" as const,
        misses: s.misses + 1,
        missed,
      };
      setState(next);
      o.block.save(next);
    },
    [finish],
  );

  const check = React.useCallback(() => {
    const { options: o, state: s } = latest.current;
    if (s.answer === null || !o.ready(s.answer)) return;
    const verdict = o.judge(s.answer);
    const checked = { ...s, checks: (s.checks ?? 0) + 1 };
    const after =
      typeof o.revealAfter === "function"
        ? o.revealAfter(s.answer)
        : o.revealAfter;
    if (o.block.preview || after === undefined) {
      land(checked, verdict);
      return;
    }
    if (typeof after === "number" && after <= 0) {
      land(checked, verdict);
      return;
    }
    // The scene plays the answer out first; the verdict lands after.
    setState({ ...checked, phase: "watching" });
    o.block.setFooter({ tone: "neutral", title: "Watch…" });
    window.clearTimeout(pending.current);
    const asked = ++waits.current;
    void Promise.resolve(after).then((wait) => {
      // A newer Check (or the block gone) wins.
      if (asked !== waits.current) return;
      pending.current = window.setTimeout(
        () => land(checked, verdict),
        Math.max(0, wait),
      );
    });
  }, [land]);

  /** Answer and Check in one tap (a self-rated card's buttons). */
  const submit = React.useCallback(
    (answer: A) => {
      const s = { ...latest.current.state, answer };
      if (s.phase !== "answering") return;
      latest.current = { ...latest.current, state: s };
      setState(s);
      check();
    },
    [check],
  );

  const { active, setFooter } = block;
  const canCheck = options.ready(state.answer);
  const answeringFooter = options.answeringFooter;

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
        {
          tone: o.predict ? "neutral" : "right",
          why: o.block.test ? undefined : sheet(o),
        },
      );
    } else if (s.phase === "revealed") {
      o.block.complete(
        { score: 0, tries: s.misses, revealed: true },
        // Missed and then shown (not Show me): still a miss on the bar.
        {
          tone:
            !s.shown && (s.missed ?? EMPTY).length > 0 ? "wrong" : "neutral",
          why: o.block.test ? undefined : sheet(o),
        },
      );
    }
    // Once, on the block becoming active with a finished draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // The bar while answering: one main button, Check. Set before the frame
  // is painted (a layout effect): Check is live in the same frame as the
  // pick that made it so, and a quick tap or Tab on it is never lost.
  React.useLayoutEffect(() => {
    if (!active || state.phase !== "answering") return;
    if (answeringFooter !== undefined) {
      setFooter(answeringFooter);
      return;
    }
    setFooter({
      tone: "neutral",
      primary: {
        label: predict ? "Lock it in" : "Check",
        disabled: !canCheck,
        onClick: check,
      },
    });
  }, [
    active,
    state.phase,
    canCheck,
    predict,
    check,
    setFooter,
    answeringFooter,
  ]);

  // After a miss: that answer's feedback, Try again, and Show me from two.
  React.useEffect(() => {
    if (!active || state.phase !== "wrong") return;
    const { options: o, state: s } = latest.current;
    setFooter({
      tone: "wrong",
      title: s.misses > 1 ? "Not this time." : "Not quite.",
      // That answer's own reason, and no "Why?" yet: the sheet explains
      // every answer, which would give the next try away.
      message: s.answer === null ? undefined : o.judge(s.answer).message,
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
    submit,
    phase: state.phase,
    misses: state.misses,
    /** Check presses so far: a scene replays its answer on each. */
    checks: state.checks ?? 0,
    /** Revealed by Show me, rather than by a wrong answer to two. */
    shown: state.shown ?? false,
    /**
     * The answer picked is on screen as wrong: just checked and missed, or
     * missed and the right one shown with it (two answers, a road test,
     * Show me: the last wrong pick keeps its cross beside the right one).
     */
    wrongShown:
      state.phase === "wrong" ||
      (state.phase === "revealed" &&
        state.answer !== null &&
        (state.missed ?? EMPTY).length > 0),
    /**
     * Answers already tried and found wrong: as in Gonasi, they stay
     * crossed out when the learner tries again.
     */
    missed: state.missed ?? EMPTY,
    /** No answering now: right, shown, passed, or waiting on Try again. */
    locked:
      settled ||
      state.phase === "wrong" ||
      state.phase === "watching" ||
      !active,
    /** Mark the right answer: once right or shown, passed, or in a preview. */
    showAnswer:
      block.preview ||
      block.settled ||
      state.phase === "right" ||
      state.phase === "revealed",
  };
}
