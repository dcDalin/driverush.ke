/**
 * The lesson player: a theory lesson one block at a time, Gonasi style.
 *
 * - On top, Close, the segmented progress bar, and the sound switch.
 * - The blocks stack in one column: done blocks stay above, read-only; the
 *   active one is the last. When it is done, the bar at the bottom says how
 *   it went and Continue reveals the next block, scrolled to the top.
 * - The bar at the bottom is the one main button (Check, Try again,
 *   Continue), the feedback, and "Why?" (the explanation, in a sheet).
 * - Progress is saved per block (`theory-store.ts`), so a reload resumes at
 *   the first block not done; a finished lesson opens fresh.
 */
import * as React from "react";
import { Link, useNavigate } from "react-router";

import { CelebrationConfetti } from "~/components/brand/celebration-confetti";
import { Icon } from "~/components/brand/icon";
import { CloseIcon, SoundIcon, StarIcon } from "~/components/brand/icons";
import { LoadingPanel } from "~/components/brand/traffic-loader";
import { Button } from "~/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import type { BlockInfo } from "~/lib/lesson/block-types";
import type { LessonModule } from "~/lib/lesson/lesson-types";
import {
  blockAnswered,
  lessonFinished,
  lessonStarted,
} from "~/lib/lesson/theory-events";
import {
  activeAttempt,
  type BlockResult,
  lessonOpened,
  resumeAt,
  useTheoryStore,
} from "~/lib/lesson/theory-store";
import { bumpPracticeStreak } from "~/lib/practice-streak";
import { useActiveTime } from "~/lib/progress/events/active-time";
import { playSfx } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import { LESSON_COMPONENTS } from "./lesson-components";
import {
  type Footer,
  LessonContext,
  type LessonRuntime,
} from "./lesson-runtime";
import { SegmentedProgress } from "./segmented-progress";

export type LessonPlayerProps = {
  lessonId: string;
  title: string;
  chapterTitle: string;
  blocks: readonly BlockInfo[];
  Body: LessonModule["default"];
  /** Every block open with its answer marked (the authoring preview). */
  preview?: boolean;
  next: { title: string; href: string } | null;
  exitTo: string;
};

export function LessonPlayer(props: LessonPlayerProps) {
  // The saved progress lives in this phone's storage: render after mount.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return <LoadingPanel label="Opening the lesson" />;
  return <Player {...props} />;
}

function Player({
  lessonId,
  title,
  chapterTitle,
  blocks,
  Body,
  preview = false,
  next,
  exitTo,
}: LessonPlayerProps) {
  const navigate = useNavigate();
  // The attempt in progress (a finished lesson has none: it starts anew).
  const stored = useTheoryStore((s) => activeAttempt(s, lessonId));
  const saved = preview ? undefined : stored;
  const sound = useTheoryStore((s) => s.sound);
  const store = useTheoryStore.getState;

  // Where to start: the attempt in progress where it was left, else the top.
  const [cursor, setCursor] = React.useState(() => {
    // A preview opens at the top, every block shown, nothing saved.
    if (preview) return 0;
    const before = activeAttempt(store(), lessonId);
    return before ? Math.min(resumeAt(blocks, before), blocks.length - 1) : 0;
  });
  // No attempt in progress: open one (once, however often React mounts).
  React.useEffect(() => {
    if (preview || activeAttempt(store(), lessonId)) return;
    store().start(lessonId);
    lessonStarted(lessonId);
  }, [preview, lessonId, store]);
  // A copy merged in from another phone waits until the lesson closes.
  React.useEffect(() => lessonOpened(), []);
  // Time on this lesson goes to the day's practice (not in a preview).
  useActiveTime("theory", { enabled: !preview });
  // When the active block came into view: how long it took to answer.
  const shownAt = React.useRef(Date.now());
  const [footer, setFooterState] = React.useState<{
    id: string;
    footer: Footer;
  } | null>(null);
  const [answered, setAnswered] = React.useState<{
    id: string;
    footer: Footer;
  } | null>(null);
  const [finished, setFinished] = React.useState<{
    stars: number;
    score: number;
    seconds: number;
    streak: number | null;
  } | null>(null);
  const [whyOpen, setWhyOpen] = React.useState(false);

  const activeId = blocks[cursor]?.id ?? "";
  const activeRef = React.useRef(activeId);
  // Before the blocks' effects run, so their footer lands on the right block.
  React.useLayoutEffect(() => {
    activeRef.current = activeId;
  }, [activeId]);
  const states = React.useRef(new Map<string, unknown>());

  const setFooter = React.useCallback((id: string, f: Footer | null) => {
    if (id !== activeRef.current) return;
    setFooterState(f ? { id, footer: f } : null);
  }, []);

  const saveState = React.useCallback(
    (id: string, state: unknown) => {
      states.current.set(id, state);
      if (!preview) store().saveDraft(lessonId, id, state);
    },
    [lessonId, preview, store],
  );

  const complete = React.useCallback(
    (id: string, result: BlockResult, feedback?: Footer) => {
      const info = blocks.find((b) => b.id === id);
      if (!info) return;
      // Once per block per attempt: a block's effect running twice (React
      // mounting it again) must not answer it twice.
      if (
        !preview &&
        activeAttempt(store(), lessonId)?.blocks[id]?.hash === info.hash
      ) {
        if (id === activeRef.current) {
          setAnswered({ id, footer: feedback ?? { tone: "neutral" } });
        }
        return;
      }
      if (!preview) {
        store().saveBlock(lessonId, info, {
          ...result,
          hash: info.hash,
          state: states.current.get(id),
        });
        blockAnswered(
          lessonId,
          info,
          result,
          (Date.now() - shownAt.current) / 1000,
          store().skills,
        );
      }
      if (id === activeRef.current) {
        setAnswered({ id, footer: feedback ?? { tone: "neutral" } });
      }
    },
    [blocks, lessonId, preview, store],
  );

  const runtime = React.useMemo<LessonRuntime>(
    () => ({
      lessonId,
      blocks,
      active: cursor,
      saved,
      preview,
      sound,
      setFooter,
      complete,
      saveState,
    }),
    [
      lessonId,
      blocks,
      cursor,
      saved,
      preview,
      sound,
      setFooter,
      complete,
      saveState,
    ],
  );

  // A block already answered (a reload after its Check) is ready to go on.
  const activeAnswered =
    answered?.id === activeId ||
    (saved?.blocks[activeId]?.hash === blocks[cursor]?.hash && !preview);

  const finish = React.useCallback(() => {
    if (sound) playSfx("complete");
    const result = preview
      ? { stars: 0, score: 0, seconds: 0 }
      : store().finish(lessonId, blocks);
    if (!preview) lessonFinished(lessonId);
    setFinished({
      ...result,
      streak: preview ? null : (bumpPracticeStreak()?.days ?? null),
    });
    window.scrollTo({ top: 0 });
  }, [blocks, lessonId, sound, store]);

  const advance = React.useCallback(() => {
    setWhyOpen(false);
    setAnswered(null);
    setFooterState(null);
    if (cursor >= blocks.length - 1) {
      finish();
      return;
    }
    setCursor((c) => c + 1);
  }, [cursor, blocks.length, finish]);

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
      if (e.key !== "Enter" || whyOpen || finished) return;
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
  }, [shown, whyOpen, finished]);

  if (finished) {
    return (
      <LessonDone
        title={title}
        {...finished}
        next={next}
        exitTo={exitTo}
        onAgain={() => {
          store().restart(lessonId);
          lessonStarted(lessonId);
          states.current.clear();
          setFinished(null);
          setCursor(0);
        }}
      />
    );
  }

  return (
    <LessonContext value={runtime}>
      <div className="min-h-dvh bg-paper">
        <header className="sticky top-0 z-20 border-b border-line bg-paper">
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close the lesson"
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
              onClick={() => store().setSound(!sound)}
              className={cn(!sound && "opacity-40")}
            >
              <Icon icon={SoundIcon} size={20} />
            </Button>
          </div>
        </header>

        <main className="mx-auto flex max-w-2xl flex-col gap-10 px-4 pt-6 pb-[60vh]">
          <div>
            <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
              {chapterTitle}
            </p>
            <h1 className="m-0 mt-1 font-display text-[30px] leading-tight font-semibold text-ink">
              {title}
            </h1>
            {preview ? (
              <p className="m-0 mt-2 inline-block rounded-soft bg-info-soft px-2 py-1 text-[13px] font-semibold text-info-strong">
                Preview: every block open, answers marked, nothing saved.
              </p>
            ) : null}
          </div>
          <Body
            components={
              LESSON_COMPONENTS as Record<string, React.ComponentType<never>>
            }
          />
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

function LessonDone({
  title,
  stars,
  score,
  seconds,
  streak,
  next,
  exitTo,
  onAgain,
}: {
  title: string;
  stars: number;
  score: number;
  seconds: number;
  streak: number | null;
  next: { title: string; href: string } | null;
  exitTo: string;
  onAgain: () => void;
}) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-paper px-4 py-10">
      {score === 100 ? (
        <CelebrationConfetti
          className="pointer-events-none absolute inset-x-0 top-1/4"
          bursts={3}
        />
      ) : null}
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          Lesson done
        </p>
        <h1 className="m-0 font-display text-[32px] leading-tight font-semibold text-ink">
          {title}
        </h1>
        <div
          className="flex gap-3"
          role="img"
          aria-label={`${stars} of 3 stars`}
        >
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={cn(
                "dr-pop grid size-16 place-items-center rounded-full",
                n <= stars
                  ? "bg-kenya-gold text-kenya-gold-foreground"
                  : "bg-state-todo text-ink-2",
              )}
              style={{ animationDelay: `${n * 140}ms` }}
            >
              <Icon icon={StarIcon} size={30} />
            </span>
          ))}
        </div>
        <dl className="m-0 grid w-full grid-cols-3 gap-3">
          <Stat label="Score" value={`${score}%`} />
          <Stat
            label="Time"
            value={`${minutes}:${String(rest).padStart(2, "0")}`}
          />
          <Stat label="Days in a row" value={streak ? String(streak) : "1"} />
        </dl>
        <div className="flex w-full flex-col gap-3">
          {next ? (
            <Button asChild size="lg" variant="ink">
              <Link to={next.href} replace>
                Next: {next.title}
              </Link>
            </Button>
          ) : null}
          <Button asChild size="lg" variant={next ? "paper" : "ink"}>
            <Link to={exitTo}>Back to the course</Link>
          </Button>
          <Button
            type="button"
            variant="quiet"
            onClick={onAgain}
            className="self-center"
          >
            Play it again
          </Button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-soft border border-line bg-surface px-2 py-3">
      <dt className="text-[12px] font-bold tracking-wide text-ink-2 uppercase">
        {label}
      </dt>
      <dd className="m-0 mt-1 font-display text-[24px] leading-none font-semibold text-ink">
        {value}
      </dd>
    </div>
  );
}
