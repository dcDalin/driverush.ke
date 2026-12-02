/**
 * The lesson player: a theory lesson one block at a time, Gonasi style.
 *
 * - On top, Close, the segmented progress bar, and the sound switch.
 * - The blocks stack in one column: done blocks stay above as they were
 *   answered; the active one is the last. Its buttons and feedback are
 *   under it, in the block (`block-actions.tsx`): the one main button
 *   (Check, Try again, Continue), how the answer went, and "Why?" (the
 *   explanation, in a sheet). Continue brings the next block to the top of
 *   the screen. No bar is fixed to the bottom.
 * - Progress is saved per block (`theory-store.ts`), so a reload resumes at
 *   the first block not done; a finished lesson opens fresh.
 *
 * The engine and the frame are shared with review sessions
 * (`block-runner.tsx`); this file says what a lesson's answers and finish
 * mean.
 */
import * as React from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  ArrowRightIcon,
  FreezeIcon,
  GoogleIcon,
  StarIcon,
} from "~/components/brand/icons";
import { LoadingPanel } from "~/components/brand/traffic-loader";
import { Button } from "~/components/ui/button";
import { THEORY_COURSE } from "~/content/theory/course";
import { analytics } from "~/lib/analytics";
import { useSession } from "~/lib/auth/session";
import { googleEnabled } from "~/lib/auth/sign-in";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import type { BlockInfo } from "~/lib/lesson/block-types";
import { courseStops, nextStop } from "~/lib/lesson/course-progress";
import type { LessonModule } from "~/lib/lesson/lesson-types";
import { pickMistakes } from "~/lib/lesson/review";
import { REVIEW_BLOCKS } from "~/lib/lesson/review-blocks.gen";
import {
  blockAnswered,
  lessonFinished,
  lessonStarted,
} from "~/lib/lesson/theory-events";
import {
  activeAttempt,
  lessonOpened,
  resumeAt,
  useTheoryStore,
} from "~/lib/lesson/theory-store";
import { bumpPracticeStreak, readPracticeStreak } from "~/lib/practice-streak";
import { ActiveTime, useActiveTime } from "~/lib/progress/events/active-time";
import { GUEST_PROGRESS_KEPT } from "~/lib/progress/guest-visit";
import { cn } from "~/lib/utils";

import { PlayerFrame, useBlockRunner } from "./block-runner";
import { feel } from "./feel";
import { lessonReady, preloadLesson } from "./lazy-blocks";
import { LESSON_COMPONENTS } from "./lesson-components";
import { LottieMoment, warmMoment } from "./lottie-moment";

export type LessonPlayerProps = {
  lessonId: string;
  title: string;
  chapterTitle: string;
  blocks: readonly BlockInfo[];
  /** Every tag the lesson writes (the lesson module's `uses`). */
  uses?: string[];
  /** The lesson's one idea, said back on the end card. */
  idea?: string;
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
  // The scenes this lesson uses, and only those, fetched before it shows:
  // nothing pops in while it is played. Here already after a warm-up.
  const { blocks, uses } = props;
  const [ready, setReady] = React.useState(() =>
    lessonReady({ blocks: [...blocks], uses }),
  );
  React.useEffect(() => {
    if (ready) return;
    let live = true;
    const done = () => {
      if (live) setReady(true);
    };
    // A piece that fails to come suspends its own block when reached.
    void preloadLesson({ blocks: [...blocks], uses }).then(done, done);
    // And one that is slow (a picture on a weak line, a tab in the
    // background) never holds the lesson closed: it opens after a few
    // seconds whatever, and the late piece shows when it comes.
    const timer = window.setTimeout(done, 3500);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [ready, blocks, uses]);
  if (!mounted || !ready) return <LoadingPanel label="Opening the lesson" />;
  return <Player {...props} />;
}

type Finished = {
  stars: number;
  score: number;
  seconds: number;
  /** The best stars, kept, when this run earned fewer (else 0). */
  kept: number;
  streak: number | null;
  /** Freezes this lesson spent on missed days; a freeze earned today. */
  frozen?: number;
  earnedFreeze?: boolean;
  /** Mistakes to fix in the whole course, and of them in this lesson. */
  mistakes: number;
  mistakesHere: number;
};

function Player({
  lessonId,
  title,
  chapterTitle,
  blocks,
  Body,
  preview = false,
  next,
  exitTo,
  idea,
}: LessonPlayerProps) {
  // The attempt in progress (a finished lesson has none: it starts anew).
  const stored = useTheoryStore((s) => activeAttempt(s, lessonId));
  const saved = preview ? undefined : stored;
  const sound = useTheoryStore((s) => s.sound);
  const store = useTheoryStore.getState;
  const [finished, setFinished] = React.useState<Finished | null>(null);

  // Where to start: the attempt in progress where it was left, else the top.
  const [initialCursor] = React.useState(() => {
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
    analytics.theoryLessonStarted({ lesson: lessonId, from: "lesson" });
  }, [preview, lessonId, store]);
  // A copy merged in from another phone waits until the lesson closes.
  React.useEffect(() => lessonOpened(), []);
  // Time on this lesson goes to the day's practice (not in a preview).
  useActiveTime("theory", { enabled: !preview && !finished });
  // The end card's time: this run's play only (taps and keys, each gap up
  // to 2 minutes, nothing while the page is hidden), not the hours since
  // the attempt was first opened.
  const played = React.useRef({ counter: new ActiveTime(120_000), total: 0 });
  React.useEffect(() => {
    if (preview || finished) return;
    const clock = played.current;
    const touch = () => clock.counter.touch(Date.now());
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        touch();
        clock.total += clock.counter.take();
      } else touch();
    };
    touch();
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [preview, finished]);
  const playedSeconds = () => {
    const clock = played.current;
    clock.counter.touch(Date.now());
    const seconds = clock.total + clock.counter.take();
    played.current = { counter: new ActiveTime(120_000), total: 0 };
    return seconds;
  };

  const runner = useBlockRunner({
    blocks,
    initialCursor,
    saved,
    preview,
    sound,
    // Once per block per attempt: a block's effect running twice (React
    // mounting it again) must not answer it twice.
    answeredBefore: (id, info) =>
      activeAttempt(store(), lessonId)?.blocks[id]?.hash === info.hash,
    onAnswer: (_id, info, result, state, seconds) => {
      store().saveBlock(lessonId, info, { ...result, hash: info.hash, state });
      blockAnswered(lessonId, info, result, seconds, store().skills);
    },
    onDraft: (id, state) => {
      if (!preview) store().saveDraft(lessonId, id, state);
    },
    onFinish: () => {
      feel("done", sound);
      const bestBefore = store().lessons[lessonId]?.stars ?? 0;
      const seconds = playedSeconds();
      const result = preview
        ? { stars: 0, score: 0, seconds: 0 }
        : { ...store().finish(lessonId, blocks), seconds };
      if (!preview) {
        lessonFinished(lessonId);
        analytics.theoryLessonCompleted({
          lesson: lessonId,
          stars: result.stars,
          score: Math.round(result.score),
          seconds: result.seconds,
        });
      }
      setFinished({
        ...result,
        // A replay that did less well: the road keeps the best, and says so.
        kept: preview ? 0 : bestBefore > result.stars ? bestBefore : 0,
        ...(() => {
          if (preview) return { streak: null };
          const before = readPracticeStreak();
          const after = bumpPracticeStreak();
          const fresh = after !== null && after.lastDay !== before?.lastDay;
          return {
            streak: after?.days ?? null,
            frozen: fresh ? (after.frozen ?? 0) : 0,
            earnedFreeze:
              fresh && (after.freezes ?? 0) > (before?.freezes ?? 0),
          };
        })(),
        ...(() => {
          const all = pickMistakes(REVIEW_BLOCKS, store(), Infinity);
          return {
            mistakes: all.length,
            mistakesHere: all.filter((b) => b.lesson === lessonId).length,
          };
        })(),
      });
      window.scrollTo({ top: 0 });
    },
  });

  // The end card's celebration is fetched as the lesson's last block is
  // reached, so the stars land the moment the card shows.
  const nearEnd = runner.cursor >= blocks.length - 2;
  React.useEffect(() => {
    if (!nearEnd || preview) return;
    for (const n of [1, 2, 3] as const) warmMoment(`stars-${n}`);
  }, [nearEnd, preview]);

  if (finished) {
    return (
      <LessonDone
        title={title}
        idea={idea}
        {...finished}
        next={next}
        exitTo={exitTo}
        onAgain={() => {
          store().restart(lessonId);
          lessonStarted(lessonId);
          analytics.theoryLessonStarted({ lesson: lessonId, from: "again" });
          runner.reset();
          setFinished(null);
        }}
      />
    );
  }

  return (
    <PlayerFrame
      runner={runner}
      blocks={blocks}
      eyebrow={chapterTitle}
      title={title}
      note={
        preview ? (
          <p className="m-0 mt-2 inline-block rounded-soft bg-info-soft px-2 py-1 text-[13px] font-semibold text-info-strong">
            Preview: every block open, answers marked, nothing saved.
          </p>
        ) : null
      }
      exitTo={exitTo}
      closeLabel="Close the lesson"
      sound={sound}
      onSound={() => store().setSound(!sound)}
    >
      <Body
        components={
          LESSON_COMPONENTS as Record<string, React.ComponentType<never>>
        }
      />
    </PlayerFrame>
  );
}

function LessonDone({
  title,
  idea,
  stars,
  score,
  seconds,
  kept,
  streak,
  frozen = 0,
  earnedFreeze = false,
  next,
  exitTo,
  onAgain,
  mistakes,
  mistakesHere,
}: {
  title: string;
  idea?: string;
  stars: number;
  score: number;
  seconds: number;
  kept: number;
  streak: number | null;
  frozen?: number;
  earnedFreeze?: boolean;
  mistakes: number;
  mistakesHere: number;
  next: { title: string; href: string } | null;
  exitTo: string;
  onAgain: () => void;
}) {
  // Read when the card shows: this lesson is done by now.
  const [upNext] = React.useState(() => {
    const s = useTheoryStore.getState();
    const stop = nextStop(
      courseStops(THEORY_COURSE.chapters, {
        lessons: s.lessons,
        play: s.play,
        roadTests: s.roadTests,
      }),
    );
    if (!stop) return next;
    return {
      title:
        stop.kind === "lesson"
          ? stop.lesson.title
          : `Road test, ${stop.chapter.title}`,
      href: stop.href,
    };
  });
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const session = useSession();
  const showSignIn = useSignInSheet((s) => s.show);
  const guest = session.status === "signed-out" && !GUEST_PROGRESS_KEPT;
  const days = streak ?? 1;
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-paper px-4 py-10">
      {/* The big moment gets the confetti (the chapter's own). */}
      {stars === 3 ? (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
          <LottieMoment
            name="chapter"
            className="aspect-square w-[min(100vw,30rem)]"
          />
        </div>
      ) : null}
      <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          Lesson done
        </p>
        <h1 className="m-0 font-display text-[32px] leading-tight font-semibold text-ink">
          {title}
        </h1>
        {idea ? (
          <p className="m-0 -mt-3 max-w-sm text-[16.5px] leading-snug text-ink-2">
            <span className="font-bold text-ink">You learned: </span>
            {idea}
          </p>
        ) : null}
        {/* The stars land one by one, each throwing sparks; a full three
            answer the third with a crown of them
            (`scripts/build-celebrations.mjs`). */}
        <LottieMoment
          name={`stars-${Math.max(0, Math.min(3, stars)) as 0 | 1 | 2 | 3}`}
          label={`${stars} of 3 stars`}
          className="-my-6 aspect-[360/220] w-full max-w-[22rem]"
          fallback={
            <div className="absolute inset-0 flex items-center justify-center gap-3">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={cn(
                    "grid size-16 place-items-center rounded-full",
                    n <= stars
                      ? "bg-kenya-gold text-kenya-gold-foreground"
                      : "bg-state-todo text-ink-2",
                  )}
                >
                  <Icon icon={StarIcon} size={30} />
                </span>
              ))}
            </div>
          }
        />
        {kept > 0 ? (
          <p className="m-0 -mt-2 text-[15px] text-ink-2">
            Your best, {kept} {kept === 1 ? "star" : "stars"}, is kept on the
            road.
          </p>
        ) : null}
        <dl className="m-0 grid w-full grid-cols-3 gap-3">
          <Stat label="Score" value={`${score}%`} />
          <Stat
            label="Time"
            value={`${minutes}:${String(rest).padStart(2, "0")}`}
          />
          <Stat label="Days in a row" value={String(days)} className="dr-pop" />
        </dl>
        {frozen > 0 || earnedFreeze ? (
          <p className="m-0 -mt-2 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-ink-2">
            <Icon icon={FreezeIcon} size={16} />
            {frozen > 0
              ? `A streak freeze kept your ${days} days alive.`
              : `${days} days in a row: you earned a streak freeze. It covers a day you miss.`}
          </p>
        ) : null}
        {guest ? (
          <div className="flex w-full items-center gap-3 rounded-soft border border-line bg-surface p-3 text-left">
            <span className="min-w-0 flex-1 text-[14px] leading-snug text-ink-2">
              {mistakes > 0
                ? `Sign in to keep your ${days}-day streak and your ${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"} for tomorrow.`
                : `Sign in to keep your ${days}-day streak and this lesson for tomorrow.`}
            </span>
            <Button
              type="button"
              size="sm"
              variant="paper"
              className="shrink-0"
              onClick={() => showSignIn("save-progress")}
            >
              {googleEnabled() ? <Icon icon={GoogleIcon} size={14} /> : null}
              Sign in
            </Button>
          </div>
        ) : null}
        <div className="flex w-full flex-col gap-3">
          {/* The one thing to do next: the course's own next stop (the
              first not done, wherever the learner has been playing), so
              this card, the course page and the top bar agree. Back to the
              course under it: it opens at this lesson's chapter. */}
          {upNext ? (
            <Button
              asChild
              size="lg"
              variant="ink"
              // A long title wraps inside the button, with room at its
              // sides, rather than running edge to edge on a phone.
              className="h-auto min-h-12 px-6 py-3 whitespace-normal"
            >
              <Link to={upNext.href} replace>
                <span className="min-w-0 text-balance">
                  Next: {upNext.title}
                </span>
                <Icon icon={ArrowRightIcon} size={18} className="shrink-0" />
              </Link>
            </Button>
          ) : null}
          <Button asChild size="lg" variant={upNext ? "paper" : "ink"}>
            <Link to={exitTo} replace>
              Back to the course
              {upNext ? null : <Icon icon={ArrowRightIcon} size={18} />}
            </Link>
          </Button>
          {mistakes > 0 ? (
            <Button asChild size="lg" variant="paper">
              {/* The number is the whole course's: said so, with this
                  lesson's share, so it never reads as this lesson's alone. */}
              <Link to="/theory/mistakes">
                {mistakesHere > 0 && mistakesHere < mistakes
                  ? `Fix your mistakes (${mistakesHere} here, ${mistakes} in all)`
                  : mistakesHere === mistakes
                    ? `Fix this lesson's mistakes (${mistakes})`
                    : `Fix your course mistakes (${mistakes})`}
              </Link>
            </Button>
          ) : null}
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

function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-soft border border-line bg-surface px-2 py-3",
        className,
      )}
    >
      <dt className="text-[12px] font-bold tracking-wide text-ink-2 uppercase">
        {label}
      </dt>
      <dd className="m-0 mt-1 font-display text-[24px] leading-none font-semibold text-ink">
        {value}
      </dd>
    </div>
  );
}
