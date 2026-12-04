/**
 * What every theory player shares, a lesson or a review session: the
 * block-at-a-time engine (`useBlockRunner`: the active block, what its
 * action strip shows, Continue, the scroll, Enter) and the frame around it
 * (`PlayerFrame`: Close, the segmented bar, sound, the stack of blocks and
 * the "Why?" sheet). The players say what an answer and a finish mean:
 * `lesson-player.tsx` and `session-player.tsx`.
 *
 * As in Gonasi, there is no bar fixed to the bottom of the screen: each
 * block carries its own buttons and feedback under it
 * (`block-actions.tsx`), an answered block keeps its feedback, and Continue
 * brings the next block to the top of the screen.
 */
import "./lesson-type.css";

import * as React from "react";
import { useNavigate } from "react-router";

import { Icon } from "~/components/brand/icon";
import { CloseIcon, FlameIcon, SoundIcon } from "~/components/brand/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button, buttonVariants } from "~/components/ui/button";
import { useSession } from "~/lib/auth/session";
import { BLOCK_TYPES, type BlockInfo } from "~/lib/lesson/block-types";
import type { BlockResult, SavedLesson } from "~/lib/lesson/theory-store";
import { playSfx } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import { AnswerKeys } from "./answer-keys";
import { warmLessonSounds } from "./feel";
import { glideTo, markStepShown } from "./glide";
import { GuestBanner } from "./guest-banner";
import { IdleNudge } from "./idle-nudge";
import {
  ActionsContext,
  type Footer,
  LessonContext,
  type LessonRuntime,
} from "./lesson-runtime";
import { SegmentedProgress } from "./segmented-progress";
import { StepBar } from "./step-bar";

/** Focus a block for the keyboard (its section), without scrolling to it. */
export function focusBlock(id: string) {
  const el = document.querySelector<HTMLElement>(
    `[data-block="${CSS.escape(id)}"]`,
  );
  el?.focus({ preventScroll: true });
}

/** The sheet and its dialog code, fetched once there is an answer to ask about. */
const loadWhySheet = () => import("./why-sheet");
const WhySheet = React.lazy(loadWhySheet);

/**
 * How a block went, for the bar on top: right first time, right later,
 * missed (wrong, and the right answer then shown: two answers, a road
 * test), or seen (shown by Show me, or a guess that is not scored).
 */
export type Outcome = "first" | "later" | "missed" | "seen";

/** How the blocks of an attempt reopened part way went, from what was saved. */
function outcomesFrom(
  blocks: readonly BlockInfo[],
  saved: SavedLesson | undefined,
): Record<string, Outcome> {
  const out: Record<string, Outcome> = {};
  if (!saved) return out;
  for (const info of blocks) {
    const result = saved.blocks[info.id];
    if (!result) continue;
    // A question kept unscored (a guess, a sandbox): seen, not won.
    const asks = (BLOCK_TYPES as Record<string, { scored: boolean }>)[info.type]
      ?.scored;
    if (!info.scored) {
      if (asks) out[info.id] = "seen";
      continue;
    }
    out[info.id] = result.revealed
      ? result.score > 0
        ? "missed"
        : "seen"
      : result.tries <= 1 && result.score > 0
        ? "first"
        : "later";
  }
  return out;
}

export type RunnerOptions = {
  /** The blocks, in order; ids are what `LessonBlock` finds them by. */
  blocks: readonly BlockInfo[];
  initialCursor: number;
  /** What blocks restore from (answers given, drafts). */
  saved: SavedLesson | undefined;
  preview: boolean;
  /** A road test (`LessonRuntime.test`). */
  test?: boolean;
  sound: boolean;
  /** Already answered in this run (a block's effect running twice). */
  answeredBefore: (id: string, info: BlockInfo) => boolean;
  /** An answer: save it, send it. `seconds`: how long the block took. */
  onAnswer: (
    id: string,
    info: BlockInfo,
    result: BlockResult,
    state: unknown,
    seconds: number,
    /** What the bar said: a road test keeps a miss's reason for the end. */
    feedback?: Footer,
  ) => void;
  onDraft?: (id: string, state: unknown) => void;
  /** The last block's Continue (Finish). */
  onFinish: () => void;
  /**
   * Revising a finished lesson: every block done, answers and reasons
   * shown, stepped through from the first with Next; the last Next is
   * `onFinish`. Nothing is answered or saved.
   */
  revise?: boolean;
};

export function useBlockRunner({
  blocks,
  initialCursor,
  saved,
  preview,
  test = false,
  sound,
  answeredBefore,
  onAnswer,
  onDraft,
  onFinish,
  revise = false,
}: RunnerOptions) {
  const [cursor, setCursor] = React.useState(
    revise ? blocks.length : initialCursor,
  );
  // A finished step looked at again (Back), or null for the live one.
  const [view, setView] = React.useState<number | null>(revise ? 0 : null);
  const shownIndex = view ?? cursor;
  const paged = !preview;
  const [footer, setFooterState] = React.useState<{
    id: string;
    footer: Footer;
  } | null>(null);
  // How each block answered in this run went: it stays under the block.
  const [feedbacks, setFeedbacks] = React.useState<Record<string, Footer>>({});
  // Scored answers right first time, in a row, in this run.
  const [streak, setStreak] = React.useState(0);
  // How each block answered in this run went, for the bar on top: right
  // first time, right later (or wrong, in a road test), or the answer shown.
  // Reopened part way: the blocks answered before read as they went, as
  // far as the saved results say (a guess is seen; an answer shown is
  // seen; one right first time is green).
  const [outcomes, setOutcomes] = React.useState<Record<string, Outcome>>(() =>
    outcomesFrom(blocks, saved),
  );
  const [why, setWhy] = React.useState<React.ReactNode>(null);
  const [whyOpen, setWhyOpen] = React.useState(false);
  // Opened at least once: only then is the sheet in the page at all.
  const [whyAsked, setWhyAsked] = React.useState(false);
  const shownAt = React.useRef(Date.now());

  const activeId = blocks[cursor]?.id ?? "";
  const activeRef = React.useRef(activeId);
  // Before the blocks' effects run, so their footer lands on the right block
  // (and set at once by `advance` and `reset`, for a block's layout effect).
  React.useLayoutEffect(() => {
    activeRef.current = activeId;
  }, [activeId]);
  const states = React.useRef(new Map<string, unknown>());

  // The latest callbacks, so the runtime stays stable.
  const latest = React.useRef({ answeredBefore, onAnswer, onDraft, onFinish });
  React.useLayoutEffect(() => {
    latest.current = { answeredBefore, onAnswer, onDraft, onFinish };
  });

  // A road test: the reasons wait for the end, for every kind of block
  // (a Why? on some verdicts and not others would give answers away).
  const quiet = React.useCallback(
    (f: Footer): Footer => (test && f.why ? { ...f, why: undefined } : f),
    [test],
  );

  const setFooter = React.useCallback(
    (id: string, f: Footer | null) => {
      if (id !== activeRef.current) return;
      setFooterState(f ? { id, footer: quiet(f) } : null);
    },
    [quiet],
  );

  const saveState = React.useCallback((id: string, state: unknown) => {
    states.current.set(id, state);
    latest.current.onDraft?.(id, state);
  }, []);

  const complete = React.useCallback(
    (id: string, result: BlockResult, feedback?: Footer) => {
      const info = blocks.find((b) => b.id === id);
      if (!info) return;
      const show = () => {
        if (id === activeRef.current) {
          setFeedbacks((all) => ({
            ...all,
            [id]: quiet(feedback ?? { tone: "neutral" }),
          }));
        }
      };
      if (!preview && latest.current.answeredBefore(id, info)) {
        show();
        return;
      }
      if (info.scored) {
        const first = result.tries <= 1 && !result.revealed && result.score > 0;
        setStreak((n) => (first ? n + 1 : 0));
        const missed =
          feedback?.tone === "wrong" ||
          (result.score === 0 && !result.revealed);
        setOutcomes((all) => ({
          ...all,
          [id]: missed
            ? "missed"
            : result.revealed
              ? "seen"
              : first
                ? "first"
                : "later",
        }));
      } else if (feedback?.tone === "neutral" && feedback.title) {
        // A guess before the teaching: seen, not won.
        setOutcomes((all) => ({ ...all, [id]: "seen" }));
      }
      if (!preview) {
        latest.current.onAnswer(
          id,
          info,
          result,
          states.current.get(id),
          (Date.now() - shownAt.current) / 1000,
          feedback,
        );
      }
      show();
    },
    [blocks, preview, quiet],
  );

  const runtime = React.useMemo<LessonRuntime>(
    () => ({
      blocks,
      active: cursor,
      saved,
      preview,
      test,
      revise,
      sound,
      setFooter,
      complete,
      saveState,
    }),
    [
      blocks,
      cursor,
      saved,
      preview,
      test,
      revise,
      sound,
      setFooter,
      complete,
      saveState,
    ],
  );

  // A block already answered (a reload after its Check) is ready to go on.
  const answered = feedbacks[activeId];
  const activeAnswered =
    answered !== undefined ||
    (!preview && saved?.blocks[activeId]?.hash === blocks[cursor]?.hash);

  const advance = React.useCallback(() => {
    setWhyOpen(false);
    setFooterState(null);
    if (cursor >= blocks.length - 1) {
      latest.current.onFinish();
      return;
    }
    // The next block arrives with a soft whoosh, a beat after Continue's
    // click (Gonasi's scroll sound, at its volume).
    if (sound) window.setTimeout(() => playSfx("whoosh", 0.2), 100);
    // The new block is the active one from now: its footer, set as it
    // renders (a layout effect, before this runner's own), must land.
    activeRef.current = blocks[cursor + 1]?.id ?? "";
    setView(null);
    setCursor((c) => c + 1);
  }, [cursor, blocks, sound]);

  /** Back a step, to look at one already finished. */
  const back = React.useCallback(() => {
    setWhyOpen(false);
    setView((v) => Math.max(0, (v ?? cursor) - 1));
  }, [cursor]);
  /** On a step, towards the live one. */
  const forward = React.useCallback(() => {
    if (revise) {
      // Revising: on to the next block; past the last, done.
      if ((view ?? 0) + 1 >= blocks.length) latest.current.onFinish();
      else setView((v) => (v ?? 0) + 1);
      return;
    }
    setView((v) => (v === null || v + 1 >= cursor ? null : v + 1));
  }, [cursor, revise, view, blocks.length]);

  /** Back to the first block, nothing answered (play it again). */
  const reset = React.useCallback(() => {
    states.current.clear();
    setStreak(0);
    setOutcomes({});
    setFeedbacks({});
    setFooterState(null);
    activeRef.current = blocks[0]?.id ?? "";
    setView(null);
    setCursor(0);
  }, [blocks]);

  React.useEffect(() => {
    shownAt.current = Date.now();
  }, [cursor]);

  // A lesson's sounds, fetched and decoded before the first is needed: a
  // verdict's sound has to land with the verdict, not after it.
  React.useEffect(() => {
    if (sound) warmLessonSounds();
  }, [sound]);

  // One step on screen: a new step starts at the top of the page, and the
  // keyboard starts on it.
  const shownBefore = React.useRef(shownIndex);
  React.useEffect(() => {
    if (!paged || shownBefore.current === shownIndex) return;
    shownBefore.current = shownIndex;
    markStepShown();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    const id = blocks[shownIndex]?.id;
    if (id) focusBlock(id);
  }, [paged, shownIndex, blocks]);

  // The authoring preview (every block stacked): bring the new block to
  // the top of the screen, under the bar (Gonasi's scroll).
  const scrolledTo = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (paged) return;
    // The same block again (React running the effect twice): nothing to do.
    if (scrolledTo.current === cursor) return;
    const resuming = scrolledTo.current === null;
    if (resuming && cursor === 0) {
      scrolledTo.current = 0;
      return;
    }
    const id = blocks[cursor]?.id;
    if (!id) return;
    // On a resume, wait for the page to settle (and the router's own scroll
    // to the top), then jump; on Continue, glide.
    const timer = window.setTimeout(
      () => {
        scrolledTo.current = cursor;
        const el = document.querySelector(`[data-block="${CSS.escape(id)}"]`);
        glideTo(el, "start", !resuming);
        // The keyboard follows: the new block is where Tab goes from.
        if (!resuming) focusBlock(id);
      },
      resuming ? 250 : 16,
    );
    return () => window.clearTimeout(timer);
  }, [paged, cursor, blocks]);

  // What the active block's action strip shows now.
  const shown = React.useMemo<Footer | null>(
    () =>
      activeAnswered
        ? {
            ...(answered ?? { tone: "neutral" as const }),
            primary: {
              label: cursor >= blocks.length - 1 ? "Finish" : "Continue",
              onClick: advance,
            },
            secondary: undefined,
          }
        : footer?.id === activeId
          ? footer.footer
          : null,
    [
      activeAnswered,
      answered,
      activeId,
      cursor,
      blocks.length,
      advance,
      footer,
    ],
  );

  // Enter presses the main button (not while typing or in a sheet); on a
  // finished step looked at again, it goes on. Alt+Left goes back.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paged && e.altKey && e.key === "ArrowLeft" && shownIndex > 0) {
        e.preventDefault();
        back();
        return;
      }
      if (e.key !== "Enter" || whyOpen) return;
      if (view !== null) {
        e.preventDefault();
        forward();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, [role=slider]")) return;
      const primary = shown?.primary;
      if (primary && !primary.disabled) {
        e.preventDefault();
        primary.onClick();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, whyOpen, paged, shownIndex, view, back, forward]);

  // Where the keyboard goes back to when the sheet closes: the "Why?" that
  // opened it (Radix only returns focus to its own trigger).
  const whyFrom = React.useRef<HTMLElement | null>(null);
  const openWhy = React.useCallback(
    (text: React.ReactNode, from?: HTMLElement | null) => {
      whyFrom.current =
        from ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      setWhy(text);
      setWhyAsked(true);
      setWhyOpen(true);
    },
    [],
  );
  const closeWhyFocus = React.useCallback((e: Event) => {
    const to = whyFrom.current;
    if (!to?.isConnected) return;
    e.preventDefault();
    to.focus({ preventScroll: true });
  }, []);
  // The first answer of a run: fetch the sheet now, so "Why?" opens at once.
  const answeredAny = Object.keys(feedbacks).length > 0;
  React.useEffect(() => {
    if (answeredAny) void loadWhySheet().catch(() => {});
  }, [answeredAny]);
  const actions = React.useMemo(
    () => ({
      activeId,
      shown,
      feedbacks,
      last: cursor >= blocks.length - 1,
      streak,
      openWhy,
      step: {
        index: shownIndex,
        total: blocks.length,
        viewing: view !== null,
        revise,
        paged,
        back,
        forward,
      },
    }),
    [
      activeId,
      shown,
      feedbacks,
      cursor,
      blocks.length,
      streak,
      openWhy,
      shownIndex,
      view,
      revise,
      paged,
      back,
      forward,
    ],
  );

  return {
    runtime,
    actions,
    outcomes,
    cursor,
    activeAnswered,
    why,
    whyOpen,
    whyAsked,
    setWhyOpen,
    closeWhyFocus,
    reset,
  };
}

export type Runner = ReturnType<typeof useBlockRunner>;

/** The page around a player: top bar, the stack of blocks, the bottom bar. */
export function PlayerFrame({
  runner,
  blocks,
  eyebrow,
  title,
  note,
  exitTo,
  closeLabel,
  sound,
  onSound,
  children,
}: {
  runner: Runner;
  blocks: readonly BlockInfo[];
  eyebrow: string;
  title: string;
  note?: React.ReactNode;
  exitTo: string;
  closeLabel: string;
  sound: boolean;
  onSound: () => void;
  /** The lesson bodies; their blocks find their place by `order`. */
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  const guest = useSession().status === "signed-out";
  const {
    runtime,
    actions,
    cursor,
    activeAnswered,
    why,
    whyOpen,
    whyAsked,
    setWhyOpen,
    closeWhyFocus,
  } = runner;
  // Leaving after two or more blocks asks first: a slip of the thumb on
  // Close should not throw away five minutes.
  const [leaving, setLeaving] = React.useState(false);
  const played = cursor + (activeAnswered ? 1 : 0);
  const paged = actions.step.paged;
  const shownIndex = actions.step.index;
  // A new step slides in: from the right going on, from the left going back.
  const stepRef = React.useRef<HTMLDivElement>(null);
  const lastShown = React.useRef(shownIndex);
  React.useEffect(() => {
    const was = lastShown.current;
    lastShown.current = shownIndex;
    const el = stepRef.current;
    if (!paged || was === shownIndex || !el?.animate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = shownIndex > was ? 28 : -28;
    el.animate(
      [
        { transform: `translateX(${from}px)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 260, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
    );
  }, [paged, shownIndex]);
  const close = () => {
    if (played >= 2 && !runtime.preview) setLeaving(true);
    else navigate(exitTo);
  };
  return (
    <LessonContext value={runtime}>
      <ActionsContext value={actions}>
        <div className="min-h-dvh bg-paper">
          {/* Every ten quiet seconds, what to act on now pulses. */}
          <IdleNudge off={runtime.preview || leaving || whyOpen} />
          {/* 1-9 or A-Z picks an answer on a computer. */}
          <AnswerKeys off={runtime.preview || leaving || whyOpen} />
          {/* The site's own button look, over the header while it has the
              keyboard; the lesson it skips to starts under the header. */}
          <a
            href="#lesson-main"
            className={cn(
              buttonVariants({ variant: "ink" }),
              "sr-only z-30 focus:not-sr-only focus:fixed focus:top-2.5 focus:left-4 focus:px-4 focus:py-2.5",
            )}
          >
            Skip to the lesson
          </a>
          <header
            className={cn(
              "sticky top-0 z-20 bg-paper",
              !paged && "border-b border-line",
            )}
          >
            <div
              className={cn(
                "mx-auto flex items-center gap-3 px-4 py-2.5",
                paged ? "max-w-3xl" : "max-w-2xl",
              )}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={closeLabel}
                onClick={close}
              >
                <Icon icon={CloseIcon} size={22} />
              </Button>
              <SegmentedProgress
                blocks={blocks}
                active={cursor}
                activeDone={activeAnswered}
                outcomes={runner.outcomes}
              />
              {paged && actions.streak >= 3 ? (
                <span
                  className="dr-pop flex items-center gap-1 text-[14px] font-bold text-rush"
                  aria-label={`${actions.streak} right in a row`}
                >
                  <Icon icon={FlameIcon} size={18} />
                  {actions.streak}
                </span>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Sound"
                aria-pressed={sound}
                onClick={onSound}
                className={cn(!sound && "opacity-40")}
              >
                <Icon icon={SoundIcon} size={20} />
              </Button>
            </div>
            {/* A guest is told on every lesson page that nothing is kept. */}
            {runtime.preview ? null : <GuestBanner />}
          </header>

          {paged ? (
            // One step on screen: centred in the room between the top bar
            // and the bar at the foot, scrolling only when it is taller.
            <main
              id="lesson-main"
              tabIndex={-1}
              // Room at the foot for the bar, as tall as it is now.
              style={{
                paddingBottom: "calc(var(--step-bar-h, 9rem) + 1.5rem)",
              }}
              className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-xl flex-col px-4 pt-2 outline-none"
            >
              <div ref={stepRef} className="lt-gap my-auto flex flex-col py-3">
                {shownIndex === 0 ? (
                  <div className="order-first">
                    <p className="lt-eyebrow m-0">{eyebrow}</p>
                    <h1 className="lt-title m-0 mt-1">{title}</h1>
                    {note}
                  </div>
                ) : null}
                {children}
              </div>
            </main>
          ) : (
            // The authoring preview: every block stacked, room below so
            // the newest block can always reach the top.
            <main
              id="lesson-main"
              tabIndex={-1}
              className="mx-auto flex max-w-2xl scroll-mt-16 flex-col gap-8 px-4 pt-6 pb-[80vh] outline-none"
            >
              <div className="order-first">
                <p className="lt-eyebrow m-0">{eyebrow}</p>
                <h1 className="lt-title m-0 mt-1">{title}</h1>
                {note}
              </div>
              {children}
            </main>
          )}
          {paged ? <StepBar /> : null}

          {whyAsked ? (
            <React.Suspense fallback={null}>
              <WhySheet
                open={whyOpen}
                onOpenChange={setWhyOpen}
                onCloseAutoFocus={closeWhyFocus}
              >
                {why}
              </WhySheet>
            </React.Suspense>
          ) : null}
          <AlertDialog open={leaving} onOpenChange={setLeaving}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Leave the lesson?</AlertDialogTitle>
                <AlertDialogDescription>
                  {guest
                    ? "You are not signed in: what you have answered lasts only while this tab is open. Sign in to keep it."
                    : "What you have answered so far is kept: you can carry on from here."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep going</AlertDialogCancel>
                <AlertDialogAction onClick={() => navigate(exitTo)}>
                  Leave
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </ActionsContext>
    </LessonContext>
  );
}
