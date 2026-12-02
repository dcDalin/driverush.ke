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
import * as React from "react";
import { useNavigate } from "react-router";

import { Icon } from "~/components/brand/icon";
import { CloseIcon, SoundIcon } from "~/components/brand/icons";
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

import { warmLessonSounds } from "./feel";
import { GuestBanner } from "./guest-banner";
import {
  ActionsContext,
  type Footer,
  LessonContext,
  type LessonRuntime,
} from "./lesson-runtime";
import { SegmentedProgress } from "./segmented-progress";

/**
 * Scrolls the page to an element and holds taps on the blocks back while it
 * glides, and for a moment after it stops (`[data-gliding]` in
 * `lesson-play.css`): a thumb on its way down never lands on whatever slid
 * under it.
 */
let glideTimer = 0;
export function glideTo(
  el: Element | null | undefined,
  block: ScrollLogicalPosition,
  smooth = true,
) {
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  // Where the page should end up, worked out here: the block's top just
  // under the lesson's header (its own scroll margin), or its foot at the
  // bottom of the screen. Measured again when needed, never assumed.
  const target = () => {
    const box = el.getBoundingClientRect();
    if (block === "end") {
      const over = box.bottom - window.innerHeight + 16;
      return over > 0 ? window.scrollY + over : window.scrollY;
    }
    const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    return Math.max(0, window.scrollY + box.top - margin);
  };
  const to = target();
  // Already there: nothing moves, so nothing waits (no tap is held back).
  if (Math.abs(to - window.scrollY) < 2) return;
  // A page in the background draws no frames: a smooth scroll would wait
  // there, then run on top of the catch-up below and go twice as far.
  const glide = smooth && !reduce && document.visibilityState === "visible";
  window.scrollTo({ top: to, behavior: glide ? "smooth" : "auto" });
  // Only a glide to a new block holds taps: it slides answers under a
  // thumb. One that brings a verdict up from below moves the very button
  // the learner is reaching for, and holding it made their first tap on
  // Continue or Try again do nothing.
  if (block !== "start") return;
  root.setAttribute("data-gliding", "");
  window.clearTimeout(glideTimer);
  const release = () => {
    window.clearTimeout(glideTimer);
    glideTimer = window.setTimeout(
      () => root.removeAttribute("data-gliding"),
      150,
    );
  };
  if (!glide) {
    release();
    return;
  }
  // Let go as soon as the page stops moving: `scrollend` where there is
  // one, else (Safari) the scroll position still for a few frames. A
  // fixed wait would hold taps for over a second on every phone without
  // `scrollend`, which is a tap that does nothing.
  window.addEventListener("scrollend", release, { once: true });
  let last = window.scrollY;
  let still = 0;
  let moved = false;
  const started = performance.now();
  const watch = () => {
    if (!root.hasAttribute("data-gliding")) return;
    const y = window.scrollY;
    if (Math.abs(y - last) < 0.5) still += 1;
    else {
      still = 0;
      moved = true;
    }
    last = y;
    const took = performance.now() - started;
    // Still after moving, or never got going, or long enough.
    if ((moved && still >= 4) || (!moved && took > 250) || took > 1200) {
      window.removeEventListener("scrollend", release);
      release();
      return;
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  // No frames at all (a page in the background): let go all the same.
  glideTimer = window.setTimeout(release, 1300);
  // A glide that stopped short (a phone dropping frames, something above
  // changing size): finish the trip at once, to where the block is now.
  // Not one that never got going: Chrome keeps it queued as a distance
  // from where it began, and it would run on top of the jump, going twice
  // as far (to the foot of the page).
  const from = window.scrollY;
  window.setTimeout(() => {
    if (Math.abs(window.scrollY - from) < 1) return;
    const now = target();
    if (Math.abs(now - window.scrollY) > 24) {
      window.scrollTo({ top: now, behavior: "auto" });
    }
  }, 900);
}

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
  ) => void;
  onDraft?: (id: string, state: unknown) => void;
  /** The last block's Continue (Finish). */
  onFinish: () => void;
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
}: RunnerOptions) {
  const [cursor, setCursor] = React.useState(initialCursor);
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
    setCursor((c) => c + 1);
  }, [cursor, blocks, sound]);

  /** Back to the first block, nothing answered (play it again). */
  const reset = React.useCallback(() => {
    states.current.clear();
    setStreak(0);
    setOutcomes({});
    setFeedbacks({});
    setFooterState(null);
    activeRef.current = blocks[0]?.id ?? "";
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

  // Bring the new block to the top of the screen, under the bar (Gonasi's
  // scroll: the block's start, smoothly; the room under the last block is
  // what lets it get there).
  const scrolledTo = React.useRef<number | null>(null);
  React.useEffect(() => {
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
  }, [cursor, blocks]);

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

  // Enter presses the main button (not while typing or in a sheet).
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || whyOpen) return;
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
  }, [shown, whyOpen]);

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
    }),
    [activeId, shown, feedbacks, cursor, blocks.length, streak, openWhy],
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
  const close = () => {
    if (played >= 2 && !runtime.preview) setLeaving(true);
    else navigate(exitTo);
  };
  return (
    <LessonContext value={runtime}>
      <ActionsContext value={actions}>
        <div className="min-h-dvh bg-paper">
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
          <header className="sticky top-0 z-20 border-b border-line bg-paper">
            <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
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

          {/* Room below, so the newest block can always reach the top. */}
          <main
            id="lesson-main"
            tabIndex={-1}
            className="mx-auto flex max-w-2xl scroll-mt-16 flex-col gap-8 px-4 pt-6 pb-[80vh] outline-none"
          >
            <div className="order-first">
              <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
                {eyebrow}
              </p>
              <h1 className="m-0 mt-1 font-display text-[30px] leading-tight font-semibold text-ink">
                {title}
              </h1>
              {note}
            </div>
            {children}
          </main>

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
