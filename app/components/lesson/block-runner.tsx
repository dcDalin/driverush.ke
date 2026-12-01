/**
 * What every theory player shares, a lesson or a review session: the
 * block-at-a-time engine (`useBlockRunner`: the active block, the bar at the
 * bottom, Continue, the scroll, Enter) and the frame around it
 * (`PlayerFrame`: Close, the segmented bar, sound, the stack of blocks, the
 * bottom bar and the "Why?" sheet). The players say what an answer and a
 * finish mean: `lesson-player.tsx` and `session-player.tsx`.
 */
import * as React from "react";
import { useNavigate } from "react-router";

import { Icon } from "~/components/brand/icon";
import { CloseIcon, SoundIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import type { BlockInfo } from "~/lib/lesson/block-types";
import type { BlockResult, SavedLesson } from "~/lib/lesson/theory-store";
import { playSfx } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import {
  type Footer,
  LessonContext,
  type LessonRuntime,
} from "./lesson-runtime";
import { SegmentedProgress } from "./segmented-progress";

export type RunnerOptions = {
  /** The blocks, in order; ids are what `LessonBlock` finds them by. */
  blocks: readonly BlockInfo[];
  initialCursor: number;
  /** What blocks restore from (answers given, drafts). */
  saved: SavedLesson | undefined;
  preview: boolean;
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
  const [answered, setAnswered] = React.useState<{
    id: string;
    footer: Footer;
  } | null>(null);
  const [whyOpen, setWhyOpen] = React.useState(false);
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
          setAnswered({ id, footer: feedback ?? { tone: "neutral" } });
        }
      };
      if (!preview && latest.current.answeredBefore(id, info)) {
        show();
        return;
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
      sound,
      setFooter,
      complete,
      saveState,
    }),
    [blocks, cursor, saved, preview, sound, setFooter, complete, saveState],
  );

  // A block already answered (a reload after its Check) is ready to go on.
  const activeAnswered =
    answered?.id === activeId ||
    (!preview && saved?.blocks[activeId]?.hash === blocks[cursor]?.hash);

  const advance = React.useCallback(() => {
    setWhyOpen(false);
    setAnswered(null);
    setFooterState(null);
    if (cursor >= blocks.length - 1) {
      latest.current.onFinish();
      return;
    }
    // The next block slides up with a soft whoosh (Gonasi's reveal).
    if (sound) playSfx("whoosh");
    setCursor((c) => c + 1);
  }, [cursor, blocks.length, sound]);

  /** Back to the first block, nothing answered (play it again). */
  const reset = React.useCallback(() => {
    states.current.clear();
    setAnswered(null);
    setFooterState(null);
    setCursor(0);
  }, []);

  React.useEffect(() => {
    shownAt.current = Date.now();
  }, [cursor]);

  // Scroll the new block to the top, under the bar.
  const first = React.useRef(true);
  React.useEffect(() => {
    const resuming = first.current;
    first.current = false;
    if (resuming && cursor === 0) return;
    const id = blocks[cursor]?.id;
    if (!id) return;
    // On a resume, wait for the page to settle (and the router's own scroll
    // to the top), then jump; on Continue, glide.
    const timer = window.setTimeout(
      () => {
        const el = document.querySelector(`[data-block="${CSS.escape(id)}"]`);
        const reduce = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        el?.scrollIntoView({
          behavior: resuming || reduce ? "auto" : "smooth",
          block: "start",
        });
      },
      resuming ? 250 : 16,
    );
    return () => window.clearTimeout(timer);
  }, [cursor, blocks]);

  // What the bottom bar shows now.
  const shown = React.useMemo<Footer | null>(
    () =>
      activeAnswered
        ? {
            ...(answered?.id === activeId
              ? answered.footer
              : { tone: "neutral" as const }),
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

  return {
    runtime,
    cursor,
    activeAnswered,
    shown,
    whyOpen,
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
  const { runtime, cursor, activeAnswered, shown, whyOpen, setWhyOpen } =
    runner;
  return (
    <LessonContext value={runtime}>
      <div className="min-h-dvh bg-paper">
        <header className="sticky top-0 z-20 border-b border-line bg-paper">
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={closeLabel}
              onClick={() => navigate(exitTo)}
            >
              <Icon icon={CloseIcon} size={22} />
            </Button>
            <SegmentedProgress
              blocks={blocks}
              active={cursor}
              activeDone={activeAnswered}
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

        <main className="mx-auto flex max-w-2xl flex-col gap-10 px-4 pt-6 pb-[60vh]">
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

        <FooterBar footer={shown} onWhy={() => setWhyOpen(true)} />
        <Sheet open={whyOpen} onOpenChange={setWhyOpen}>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>Why?</SheetTitle>
            </SheetHeader>
            <SheetBody className="pb-8 text-[17px] leading-relaxed">
              {shown?.why}
            </SheetBody>
          </SheetContent>
        </Sheet>
      </div>
    </LessonContext>
  );
}

function FooterBar({
  footer,
  onWhy,
}: {
  footer: Footer | null;
  onWhy: () => void;
}) {
  const tone = footer?.tone ?? "neutral";
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)]",
        tone === "right" && "border-success-line bg-success-soft",
        tone === "wrong" && "border-danger-line bg-danger-soft",
        tone === "neutral" && "border-line bg-paper",
      )}
    >
      <div
        aria-live="polite"
        className="mx-auto flex max-w-2xl flex-col gap-3 px-4 py-3.5"
      >
        {footer?.title || footer?.message ? (
          <div
            key={`${footer.title}-${tone}`}
            className="dr-rise flex items-start gap-3"
          >
            <div className="min-w-0 flex-1">
              {footer.title ? (
                <p
                  className={cn(
                    "m-0 text-[18px] font-bold",
                    tone === "right" && "text-success-strong",
                    tone === "wrong" && "text-danger-strong",
                    tone === "neutral" && "text-ink",
                  )}
                >
                  {footer.title}
                </p>
              ) : null}
              {footer.message ? (
                <p
                  className={cn(
                    "m-0 mt-0.5 text-[15.5px] leading-snug",
                    tone === "right" && "text-success-strong",
                    tone === "wrong" && "text-danger-strong",
                    tone === "neutral" && "text-ink-2",
                  )}
                >
                  {footer.message}
                </p>
              ) : null}
            </div>
            {footer.why ? (
              <Button
                type="button"
                variant="quiet"
                onClick={onWhy}
                className="shrink-0"
              >
                Why?
              </Button>
            ) : null}
          </div>
        ) : null}
        {footer?.primary || footer?.secondary ? (
          <div className="flex items-center gap-3">
            {footer.secondary ? (
              <Button
                type="button"
                variant="paper"
                size="lg"
                onClick={footer.secondary.onClick}
                className="flex-1"
              >
                {footer.secondary.label}
              </Button>
            ) : null}
            {footer.primary ? (
              <Button
                type="button"
                size="lg"
                variant={
                  tone === "right" ? "green" : tone === "wrong" ? "rush" : "ink"
                }
                disabled={footer.primary.disabled}
                onClick={footer.primary.onClick}
                className="flex-[2]"
              >
                {footer.primary.label}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
