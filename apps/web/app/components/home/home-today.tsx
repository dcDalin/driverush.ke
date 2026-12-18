/**
 * Home for a learner who has begun, Brilliant's clean way: "What should we
 * do today?", then one course in full with its one button, then the other
 * courses as tiles with how far the learner is, a few quick things as
 * chips (the course map, `/learn`, among them), the session's one offer
 * card when a moment has come (`OfferCard`), and what an account keeps
 * (`HomeAccount`).
 *
 * The course in full is the Model Town Board (owner, 2026-12-03: the board
 * first, then the road signs, then theory): its Continue, its numbers, the
 * test date card. Only a learner who has started theory and not the board
 * gets theory in full instead, so nobody is pulled away from what they are
 * doing. The tiles follow the same order: board, signs, theory.
 */
import { Button } from "@workspace/ui/components/ui/button";
import type * as React from "react";
import { Link } from "react-router";

import { CourseCard } from "~/components/board/board-levels";
import { freeDriveHref } from "~/components/board/free-drive-row";
import { useCourseStart } from "~/components/board/use-course-start";
import { CourseStart } from "~/components/course/course-start";
import { LeaderboardRowLink } from "~/components/leaderboard/leaderboard-row-link";
import { TheoryToday } from "~/components/lesson/theory-today";
import { useTheoryStart } from "~/components/lesson/use-theory-start";
import { OfferCard } from "~/components/pass/offer-card";
import { MISTAKES_PATH, REVIEW_PATH } from "~/content/theory/course";
import { useSession } from "~/lib/auth/session";
import { useMe } from "~/lib/auth/use-me";
import { whoIs } from "~/lib/auth/who-is";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { useDailyDrive } from "~/lib/daily-drive";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { masteredCount } from "~/lib/pelican-progress";
import { SIGN_COUNT, SIGN_GAMES, SIGN_IDS } from "~/lib/road-signs";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { useSignProgress } from "~/lib/use-sign-progress";

import { CourseTile } from "./course-tile";
import { HomeAccount } from "./home-account";

/** The other courses' words, shared with home's skeleton. */
export const COURSE_WORDS = {
  board: {
    title: "Model Town Board",
    line: "Drive the examiner's board: lanes, the roundabout, routes and parking.",
  },
  signs: {
    title: "Road signs",
    line: "Spin them in 3D, or name them on the Pelican chart.",
  },
  theory: {
    title: "Driving theory",
    line: "The rules of the road, as situations you decide in.",
  },
} as const;

/** Signs known in either trainer: the better of the two. */
function useSignsKnown(): number {
  const signs = useSignProgress();
  return signs
    ? Math.max(
        masteredCount(signs.pelican, SIGN_IDS),
        masteredCount(signs["3d"], SIGN_IDS),
      )
    : 0;
}

/** Whether this learner leads with theory: theory begun, the board not. */
function theoryLeads(theoryStarted: boolean, levelsDone: number) {
  return theoryStarted && levelsDone === 0;
}

export function HomeToday() {
  const session = useSession();
  // The wall's profile (`useMe`) names them before the browser's session is read.
  const me = useMe();
  const name =
    session.status === "signed-in"
      ? whoIs(session.user).firstName
      : (me?.fullName?.trim().split(/\s+/)[0] ?? null);
  const theory = useTheoryStart();
  const board = useCourseStart();
  const known = useSignsKnown();
  const daily = useDailyDrive();
  const theoryFirst = theoryLeads(theory.started, board.done);

  return (
    <section className="mx-auto w-full max-w-xl px-5 pt-8 pb-10 sm:pt-14">
      {name ? (
        <p className="m-0 mb-2 text-[14px] font-semibold text-ink-3">
          Welcome back, {name}
        </p>
      ) : null}
      <h1 className="m-0 mb-6 font-headline text-[clamp(36px,7vw,52px)] leading-[1.05] font-normal tracking-tight text-ink [&_em]:text-rush [&_em]:italic">
        What should we do <em>today?</em>
      </h1>

      {theoryFirst ? <TheoryLead /> : <CourseCard full />}

      <OfferCard className="mt-6" />

      <div className="mt-6 flex flex-wrap gap-2.5">
        {daily && !daily.done ? (
          <Chip to={daily.href}>Today&apos;s drive: {daily.task.title}</Chip>
        ) : null}
        <Chip to={freeDriveHref("home")}>Free drive</Chip>
        {theory.started ? <Chip to={REVIEW_PATH}>Review</Chip> : null}
        {theory.started ? (
          <Chip to={MISTAKES_PATH}>Fix my mistakes</Chip>
        ) : null}
        <Chip to="/learn">Your course map</Chip>
      </div>

      <h2 className="m-0 mt-10 mb-4 font-headline text-[28px] leading-tight font-normal tracking-tight text-ink">
        Your other courses
      </h2>
      <div className="grid gap-3">
        {theoryFirst ? (
          <CourseTile
            course="board"
            title={COURSE_WORDS.board.title}
            line={COURSE_WORDS.board.line}
            action={board.label}
            href={board.href}
            progress={{
              done: board.done,
              total: COURSE_LEVELS.length,
              unit: "levels",
            }}
            surface="returning"
          />
        ) : null}
        <CourseTile
          course="signs"
          title={COURSE_WORDS.signs.title}
          line={COURSE_WORDS.signs.line}
          action={known > 0 ? "Continue" : `Start ${ROUND_SIZE} signs`}
          href={
            known > 0
              ? "/road-signs"
              : trainerHref(SIGN_GAMES[0]?.to ?? "/road-signs", { go: true })
          }
          progress={{ done: known, total: SIGN_COUNT, unit: "signs known" }}
          surface="returning"
        />
        {!theoryFirst ? (
          <CourseTile
            course="theory"
            title={COURSE_WORDS.theory.title}
            line={COURSE_WORDS.theory.line}
            action={theory.started ? "Continue" : "Start lesson 1"}
            href={theory.href}
            progress={{
              done: theory.done,
              total: theory.total,
              unit: "lessons",
            }}
            surface="returning"
          />
        ) : null}
      </div>

      <div className="mt-8 grid gap-4">
        {theory.started ? (
          <TheoryToday lessonsDone={theory.done} lessonsTotal={theory.total} />
        ) : null}
        <HomeAccount />
        <LeaderboardRowLink />
      </div>
    </section>
  );
}

/** Theory in full, for a learner who is in theory and not the board. */
function TheoryLead() {
  const theory = useTheoryStart();
  const progress = useTheoryProgress({ server: true });
  const next = progress.next;
  return (
    <CourseStart
      course="theory"
      href={theory.href}
      label={theory.started ? "Continue" : "Start lesson 1"}
      progress={{
        next: !next
          ? "Review what you have learnt"
          : next.kind === "road_test"
            ? `Road test: ${next.chapter.title}`
            : next.lesson.title,
        done: theory.done,
        total: theory.total,
        unit: "Lessons",
      }}
    />
  );
}

function Chip({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Button
      asChild
      variant="paper"
      // No wider than the row: a long one (today's drive) is cut to fit.
      className="h-11 max-w-full rounded-full px-5 text-[14.5px] font-semibold"
    >
      <Link prefetch={linkPrefetch()} to={to}>
        <span className="min-w-0 truncate">{children}</span>
      </Link>
    </Button>
  );
}
