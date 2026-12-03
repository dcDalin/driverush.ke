/**
 * Home for a learner who has begun, Brilliant's clean way (owner,
 * 2026-12-03): "What should we do today?", one card per course to swipe
 * through (the one they are in first: its picture, how far they are,
 * what is next, one pill button), then a few quick things to do as chips
 * (Review, Mistakes, Today's drive, Free drive), then how today is going
 * (`TheoryToday`) and what an account keeps (`HomeAccount`).
 */
import * as React from "react";
import { Link } from "react-router";

import { freeDriveHref } from "~/components/board/free-drive-row";
import { useCourseStart } from "~/components/board/use-course-start";
import { CourseCover, type CourseId } from "~/components/course/course-cover";
import { TheoryToday } from "~/components/lesson/theory-today";
import { useTheoryStart } from "~/components/lesson/use-theory-start";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { MISTAKES_PATH, REVIEW_PATH } from "~/content/theory/course";
import { analytics } from "~/lib/analytics";
import { useSession } from "~/lib/auth/session";
import { whoIs } from "~/lib/auth/who-is";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { useDailyDrive } from "~/lib/daily-drive";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { masteredCount } from "~/lib/pelican-progress";
import { SIGN_COUNT, SIGN_GAMES, SIGN_IDS } from "~/lib/road-signs";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { useSignProgress } from "~/lib/use-sign-progress";
import { cn } from "~/lib/utils";

import { HomeAccount } from "./home-account";

type Card = {
  course: CourseId;
  title: string;
  /** Where they are: "Chapter 3", "Level 12". */
  place: string;
  done: number;
  total: number;
  next: string;
  action: string;
  href: string;
  started: boolean;
};

export function HomeToday() {
  const session = useSession();
  const name =
    session.status === "signed-in" ? whoIs(session.user).firstName : null;
  const theory = useTheoryStart();
  const progress = useTheoryProgress({ server: true });
  const board = useCourseStart();
  const signs = useSignProgress();
  const daily = useDailyDrive();
  const known = signs
    ? Math.max(
        masteredCount(signs.pelican, SIGN_IDS),
        masteredCount(signs["3d"], SIGN_IDS),
      )
    : 0;

  const next = progress.next;
  const theoryCard: Card = {
    course: "theory",
    title: "Driving theory",
    place: next ? `Chapter ${next.chapter.n}` : "Every chapter done",
    done: theory.done,
    total: theory.total,
    next: !next
      ? "Review what you have learnt"
      : next.kind === "road_test"
        ? `Road test: ${next.chapter.title}`
        : next.lesson.title,
    action: theory.started ? "Continue" : "Start",
    href: theory.href,
    started: theory.started,
  };
  const boardCard: Card = {
    course: "board",
    title: "Model Town Board",
    place: board.next.kind === "mock" ? "Mock test" : `Level ${board.next.n}`,
    done: board.done,
    total: COURSE_LEVELS.length,
    next: board.detail,
    action: board.done > 0 ? "Continue" : "Start",
    href: board.href,
    started: board.done > 0,
  };
  const signsCard: Card = {
    course: "signs",
    title: "Road signs",
    place: `${known} of ${SIGN_COUNT} known`,
    done: known,
    total: SIGN_COUNT,
    next: `${ROUND_SIZE} signs at a time`,
    action: known > 0 ? "Continue" : "Start",
    href:
      known > 0
        ? "/road-signs"
        : trainerHref(SIGN_GAMES[0]?.to ?? "/road-signs", { go: true }),
    started: known > 0,
  };
  // The course they are in first, then the others they have begun, then
  // the rest.
  const cards = [theoryCard, boardCard, signsCard].sort(
    (a, b) => Number(b.started) - Number(a.started),
  );

  return (
    <>
      <section className="mx-auto w-full max-w-xl px-5 pt-8 sm:pt-14">
        {name ? (
          <p className="m-0 mb-2 text-[14px] font-semibold text-ink-3">
            Welcome back, {name}
          </p>
        ) : null}
        <h1 className="m-0 font-headline text-[clamp(36px,7vw,52px)] leading-[1.05] font-normal tracking-tight text-ink [&_em]:text-rush [&_em]:italic">
          What should we do <em>today?</em>
        </h1>
        <CourseCarousel cards={cards} />
        <div className="mt-6 flex flex-wrap gap-2.5">
          {theory.started ? <Chip to={REVIEW_PATH}>Review</Chip> : null}
          {theory.started ? (
            <Chip to={MISTAKES_PATH}>Fix my mistakes</Chip>
          ) : null}
          {daily && !daily.done ? (
            <Chip to={daily.href}>Today&apos;s drive: {daily.task.title}</Chip>
          ) : null}
          <Chip to={freeDriveHref("home")}>Free drive</Chip>
        </div>
      </section>
      <section className="mx-auto w-full max-w-xl px-5 pt-8 pb-10">
        <TheoryToday lessonsDone={theory.done} lessonsTotal={theory.total} />
        <div className="mt-4">
          <HomeAccount levelsDone={board.done} lessonsDone={theory.done} />
        </div>
      </section>
    </>
  );
}

/** The courses as cards to swipe through, with a dot for each. */
function CourseCarousel({ cards }: { cards: readonly Card[] }) {
  const track = React.useRef<HTMLDivElement>(null);
  const [at, setAt] = React.useState(0);
  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const go = (i: number) => {
    const el = track.current;
    el?.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };
  return (
    <div className="mt-6">
      <div
        ref={track}
        onScroll={onScroll}
        className="-mx-5 flex snap-x snap-mandatory gap-0 overflow-x-auto px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="region"
        aria-roledescription="carousel"
        aria-label="Your courses"
      >
        {cards.map((card, i) => (
          <div
            key={card.course}
            className="w-full shrink-0 snap-center px-5 pb-1"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${cards.length}: ${card.title}`}
          >
            <CourseCard card={card} first={i === 0} />
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-center gap-2">
        {cards.map((card, i) => (
          <Button
            key={card.course}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Show ${card.title}`}
            aria-current={i === at ? "true" : undefined}
            onClick={() => go(i)}
            className="size-6 rounded-full"
          >
            <span
              className={cn(
                "size-2.5 rounded-full transition-colors",
                i === at ? "bg-rush" : "bg-ink/20",
              )}
            />
          </Button>
        ))}
      </div>
    </div>
  );
}

function CourseCard({ card, first }: { card: Card; first: boolean }) {
  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      <p className="m-0 text-[14px] font-semibold text-ink-3">
        {first && card.started ? "Continue learning" : "For your test"}
      </p>
      <div className="aspect-[16/9] overflow-hidden rounded-2xl border border-line">
        <CourseCover course={card.course} view="banner" />
      </div>
      <div className="grid justify-items-center gap-1 text-center">
        <h2 className="m-0 font-display text-[22px] leading-tight font-bold text-ink">
          {card.title}
        </h2>
        <p className="m-0 text-[12px] font-bold tracking-wider text-rush uppercase">
          {card.place}
        </p>
      </div>
      <Progress
        value={(card.done / Math.max(1, card.total)) * 100}
        tone="green"
        showTicks={false}
        className="h-2"
        aria-label={`${card.done} of ${card.total}`}
      />
      <p className="m-0 text-center text-[14.5px] text-ink-3">
        Next up: <span className="font-semibold text-ink">{card.next}</span>
      </p>
      <Button asChild variant="rush" size="xl">
        <Link
          prefetch={linkPrefetch()}
          to={card.href}
          onClick={() =>
            analytics.homeCourseClicked({
              course: card.course,
              started: card.started,
              surface: "returning",
            })
          }
        >
          {card.action}
        </Link>
      </Button>
    </article>
  );
}

function Chip({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Button
      asChild
      variant="paper"
      className="h-11 rounded-full px-5 text-[14.5px] font-semibold"
    >
      <Link prefetch={linkPrefetch()} to={to}>
        {children}
      </Link>
    </Button>
  );
}
