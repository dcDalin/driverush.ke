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
import { Button } from "~/components/ui/button";
import type { BlockInfo } from "~/lib/lesson/block-types";
import type { BlockResult, SavedLesson } from "~/lib/lesson/theory-store";
import { playSfx } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import { warmLessonSounds } from "./feel";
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
  const glide = smooth && !reduce;
  window.scrollTo({ top: to, behavior: glide ? "smooth" : "auto" });
  root.setAttribute("data-gliding", "");
  window.clearTimeout(glideTimer);
  const release = () => {
    window.clearTimeout(glideTimer);
    glideTimer = window.setTimeout(
      () => root.removeAttribute("data-gliding"),
      300,
    );
  };
  if (!glide) {
    release();
    return;
  }
  window.addEventListener("scrollend", release, { once: true });
  // A browser with no `scrollend`: let go anyway.
  glideTimer = window.setTimeout(release, 1200);
  // A glide that never got going or stopped short (a phone dropping
  // frames, a page in the background, something above changing size):
  // finish the trip at once, to where the block is now.
  window.setTimeout(() => {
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

/** How a block went, as the bar on top shows it. */
export type Outcome = "first" | "later" | "seen";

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
  const [outcomes, setOutcomes] = React.useState<Record<string, Outcome>>({});
  const [why, setWhy] = React.useState<React.ReactNode>(null);
  const [whyOpen, setWhyOpen] = React.useState(false);
  // Opened at least once: only then is the sheet in the page at all.
  const [whyAsked, setWhyAsked] = React.useState(false);
  const shownAt = React.useRef(Date.now());

  const activeId = blocks[cursor]?.id ?? "";
  const activeRef = React.useRef(activeId);
  // Before the blocks' effects run, so their footer lands on the right block.
  React.useLayoutEffect(() => {
    activeRef.current = activeId;
  }, [activeId]);
  const states = React.useRef(new Map<string, unknown>());

  // The latest callbacks, so the runtime stays stable.
  const latest = React.useRef({ answeredBefore, onAnswer, onDraft, onFinish });
  React.useLayoutEffect(() => {
    latest.current = { answeredBefore, onAnswer, onDraft, onFinish };
  });

  const setFooter = React.useCallback((id: string, f: Footer | null) => {
    if (id !== activeRef.current) return;
    setFooterState(f ? { id, footer: f } : null);
  }, []);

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
            [id]: feedback ?? { tone: "neutral" },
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
        setOutcomes((all) => ({
          ...all,
          [id]: result.revealed ? "seen" : first ? "first" : "later",
        }));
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
    [blocks, preview],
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
    setCursor((c) => c + 1);
  }, [cursor, blocks.length, sound]);

  /** Back to the first block, nothing answered (play it again). */
  const reset = React.useCallback(() => {
    states.current.clear();
    setStreak(0);
    setOutcomes({});
    setFeedbacks({});
    setFooterState(null);
    setCursor(0);
  }, []);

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

  const openWhy = React.useCallback((text: React.ReactNode) => {
    setWhy(text);
    setWhyAsked(true);
    setWhyOpen(true);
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
  const {
    runtime,
    actions,
    cursor,
    activeAnswered,
    why,
    whyOpen,
    whyAsked,
    setWhyOpen,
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
          <a
            href="#lesson-main"
            className="sr-only z-30 rounded-soft bg-ink px-3 py-2 text-paper focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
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
                test={runtime.test ?? false}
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
          </header>

          {/* Room below, so the newest block can always reach the top. */}
          <main
            id="lesson-main"
            tabIndex={-1}
            className="mx-auto flex max-w-2xl flex-col gap-8 px-4 pt-6 pb-[80vh] outline-none"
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
              <WhySheet open={whyOpen} onOpenChange={setWhyOpen}>
                {why}
              </WhySheet>
            </React.Suspense>
          ) : null}
          <AlertDialog open={leaving} onOpenChange={setLeaving}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Leave the lesson?</AlertDialogTitle>
                <AlertDialogDescription>
                  What you have answered so far is kept: you can carry on from
                  here.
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
