/**
 * The course, in two parts (owner, 2026-11-28: home says what is next, the
 * Board page is the course's map):
 *
 *   CourseCard   the picture, one button that starts the course or carries
 *                on with it, and how far along the learner is. `full` adds
 *                their numbers (board ready, days in a row, today), the test
 *                date card and "add to home screen": that is the home page
 *                of a learner who has started. The Board page keeps it slim.
 *   BoardLevels  the Board page's working part: the slim card, then the
 *                units, the mock test and "Explore the board".
 *
 * Today's drive and Free drive sit on home only (and in the game's More
 * menu): the Board page had seven ways to drive at once.
 *
 * The units: Each unit links to its levels
 * on the levels page (`level-picker.tsx`), where any level can be picked by
 * its picture. All of it is in the server's HTML. What is done, and which
 * level is next, is filled in from this browser's saved progress once the
 * page is running.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  ChevronRightIcon,
  FlameIcon,
  LockIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { CourseLabel } from "~/components/board/course-label";
import { TestCard } from "~/components/board/test-card";
import { InstallNudge } from "~/components/brand/install-nudge";
import { CourseStart } from "~/components/course/course-start";
import { openStreakSheet } from "~/components/streak/streak-sheet-store";
import {
  COURSE_LEVELS,
  DAILY_GOAL,
  doneCount,
  levelDone,
  nextLevel,
  readiness,
  UNITS,
  type UnitState,
  unitState,
  weakestDrive,
} from "~/lib/board/curriculum";
import {
  BOARD_LEVELS_PATH,
  BOARD_PLAY_PATH,
  levelHref,
} from "~/lib/board-guides";
import { dayKey, usePracticeStreak } from "~/lib/practice-streak";
import {
  cardStage,
  type TestCardStage,
  today as todayKey,
  useTestRecord,
} from "~/lib/test-date";
import { planLine, testPlan } from "~/lib/test-plan";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { useCourseProgress } from "~/lib/use-course-progress";

const TOTAL = COURSE_LEVELS.length;
/** More levels today than this are said as "2 of 9", not drawn as dots. */
const MAX_DOTS = 6;

/** Layout for a quiet-rush Button: a long level name wraps. */
const quiet = "h-auto min-h-11 justify-start text-left whitespace-normal";

export function CourseCard({
  full = false,
  className,
}: {
  /** The learner's numbers, the test date card and the install nudge too. */
  full?: boolean;
  className?: string;
}) {
  const saved = useCourseProgress();
  const empty = { learned: [], bestStars: {} };
  const done = saved ? doneCount(saved) : 0;
  const next = nextLevel(saved ?? empty);
  const mock = next.kind === "mock";
  const href = mock ? BOARD_PLAY_PATH : levelHref(next.id);
  const label = mock
    ? "Take the mock test"
    : done > 0
      ? `Continue: level ${next.n}`
      : "Start level 1";
  const ready = saved ? readiness(saved) : 0;
  const streak = usePracticeStreak();
  const today =
    saved?.daily && saved.daily.day === dayKey(Date.now())
      ? saved.daily.done
      : 0;
  // With every level done, the one to drive again is the one with fewest stars.
  const weakest = saved && mock ? weakestDrive(saved) : undefined;
  // The NTSA test: asked for after a few levels, asked about once it's past.
  const [test, updateTest] = useTestRecord();
  const now = todayKey();
  const testStage = test && saved ? cardStage(test, done, now) : null;
  // What the date buys: levels a day to be ready in time, and today's share.
  const plan = test
    ? testPlan(test, done, TOTAL, today, now)
    : ({ kind: "none" } as const);
  const goal = plan.kind === "levels" ? plan.perDay : DAILY_GOAL;
  // Once asked, the card stays for this visit, so its thanks can be read.
  const [testCard, setTestCard] = React.useState<TestCardStage | null>(null);
  React.useEffect(() => {
    if (testStage) setTestCard((was) => was ?? testStage);
  }, [testStage]);

  return (
    <div className={cn("grid gap-5", className)}>
      <CourseStart
        course="board"
        href={href}
        label={
          <CourseLabel label={label} ready={saved != null} started={done > 0} />
        }
        progress={{
          next: mock ? "Every level is done." : next.title,
          done,
          total: TOTAL,
          unit: "Levels",
        }}
      >
        {/* Only for a learner who has started: a first visit stays one button. */}
        {full && saved && done > 0 && (
          <dl className="m-0 grid grid-cols-3 gap-2 rounded-2xl bg-paper-2 px-2 py-3 text-center">
            <div>
              <dt className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                Board ready
              </dt>
              <dd className="m-0 mt-0.5 font-display text-[20px] leading-none font-bold text-ink tabular-nums">
                {ready}%
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                Days in a row
              </dt>
              <dd className="m-0 mt-0.5">
                {/* Opens the streak sheet (the top bar's chip owns it). */}
                <Button
                  variant="ghost"
                  onClick={() => openStreakSheet("board_levels")}
                  aria-label={`${streak?.days ?? 0} days in a row. Open your streak.`}
                  className="h-auto gap-1 rounded-full px-2 py-0.5 font-display text-[20px] leading-none font-bold text-ink tabular-nums"
                >
                  <Icon
                    icon={FlameIcon}
                    size={16}
                    className={
                      streak?.practisedToday ? "text-rush" : "text-ink-3"
                    }
                  />
                  {streak?.days ?? 0}
                </Button>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                Today
              </dt>
              {/* With a test date, today's share of the plan; more than
                  a row of dots holds is said as a count. */}
              {goal > MAX_DOTS ? (
                <dd className="m-0 mt-0.5 font-display text-[20px] leading-none font-bold text-ink tabular-nums">
                  {Math.min(today, goal)}
                  <span className="text-[13px] text-ink-3"> of {goal}</span>
                </dd>
              ) : (
                <dd
                  className="m-0 mt-1.5 flex items-center justify-center gap-1.5"
                  aria-label={`${Math.min(today, goal)} of ${goal} levels today`}
                >
                  {Array.from({ length: goal }, (_, i) => (
                    <span
                      key={i}
                      aria-hidden
                      className={cn(
                        "size-3 rounded-full border border-line",
                        i < today ? "bg-kenya-green" : "bg-paper-2",
                      )}
                    />
                  ))}
                </dd>
              )}
            </div>
          </dl>
        )}
        {full && saved && planLine(plan) && (
          <p className="m-0 text-center text-[14px] font-semibold text-ink">
            {planLine(plan)}
          </p>
        )}
        {weakest && weakest.kind === "drive" && (
          <Button variant="quiet-rush" asChild className={quiet}>
            <Link prefetch={linkPrefetch()} to={levelHref(weakest.id)}>
              Or get 3 stars on level {weakest.n}: {weakest.title}
            </Link>
          </Button>
        )}
      </CourseStart>

      {/* After a finished level, not before: a first visit is not asked for
          anything. */}
      {/* One card at a time, and the test comes first. */}
      {!full ? null : test && testCard ? (
        <TestCard
          stage={testCard}
          record={test}
          update={updateTest}
          levelsDone={done}
          doneToday={today}
          readiness={ready}
          mockBestClean={saved?.mockBest?.clean ?? 0}
          surface="course_page"
        />
      ) : (
        done >= 1 && <InstallNudge surface="levels_page" />
      )}
    </div>
  );
}

export function BoardLevels({ className }: { className?: string }) {
  const saved = useCourseProgress();
  const units = UNITS.filter((unit) => unit.id !== "mock");
  return (
    <div
      id="levels"
      className={cn("grid scroll-mt-20 gap-5 text-left", className)}
    >
      <CourseCard />

      <div className="mx-auto mt-14 grid w-full max-w-3xl gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <h2 className="m-0 font-headline text-[clamp(32px,4.6vw,48px)] leading-[1.05] font-normal tracking-tight text-ink">
            Units
          </h2>
          <Button variant="quiet-rush" asChild className={quiet}>
            <Link prefetch={linkPrefetch()} to={BOARD_LEVELS_PATH}>
              All levels
            </Link>
          </Button>
        </div>
        <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {units.map((unit, i) => {
            const unitDone = saved
              ? unit.levels.filter((l) => levelDone(l, saved)).length
              : 0;
            const state: UnitState = saved ? unitState(unit, saved) : "open";
            return (
              <li key={unit.id}>
                <Link
                  prefetch={linkPrefetch()}
                  to={`${BOARD_LEVELS_PATH}#unit-${unit.id}`}
                  className={cn(
                    "flex h-full min-h-16 raised items-center gap-3 rounded-3xl border bg-surface p-5 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush",
                    state === "done"
                      ? "border-success-line bg-state-done-soft lip-green"
                      : state === "current"
                        ? "border-rush/60"
                        : state === "locked"
                          ? "border-dashed border-line"
                          : "border-line",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                      Unit {i + 1}
                      {state === "current" && (
                        <span className="rounded-full bg-rush px-2 py-0.5 leading-none text-primary-foreground normal-case">
                          In progress
                        </span>
                      )}
                      {state === "done" && (
                        <span className="text-success-strong">Done</span>
                      )}
                    </span>
                    <span
                      className={cn(
                        "mt-1 block font-display text-[18px] leading-tight font-semibold tracking-tight",
                        state === "locked" && "text-ink-2",
                      )}
                    >
                      {unit.title}
                    </span>
                    <span className="mt-1 block text-[14px] leading-snug text-ink-3">
                      {unit.blurb}
                    </span>
                  </span>
                  {/* As wide with a tick or a lock as without, so the
                      words beside it wrap the same before and after the
                      learner's progress is read. */}
                  <span
                    data-course-progress
                    className={cn(
                      "inline-flex min-w-16 shrink-0 items-center justify-end gap-1 text-[13px] font-semibold tabular-nums",
                      state === "done" ? "text-success-strong" : "text-ink-3",
                    )}
                  >
                    {state === "done" && <Icon icon={CheckIcon} size={12} />}
                    {state === "locked" && (
                      <>
                        <Icon icon={LockIcon} size={12} />
                        <span className="sr-only">Ahead of you.</span>
                      </>
                    )}
                    {unitDone} / {unit.levels.length}
                  </span>
                  <Icon
                    icon={ChevronRightIcon}
                    size={18}
                    className="shrink-0 text-ink-3"
                  />
                </Link>
              </li>
            );
          })}
        </ol>

        <Link
          prefetch={linkPrefetch()}
          to={BOARD_PLAY_PATH}
          className="flex min-h-16 raised items-center gap-3 rounded-3xl border border-line bg-surface p-5 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[18px] leading-tight font-semibold tracking-tight">
              Mock test
            </span>
            <span className="mt-1 block text-[14px] leading-snug text-ink-3">
              Five tasks picked for you, mixed from every unit. Take it any
              time.
            </span>
            {saved?.mockBest && (
              <span className="mt-1.5 block text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                Best: {saved.mockBest.clean} of {saved.mockBest.total} clean
              </span>
            )}
          </span>
          <Badge variant="rush" className="shrink-0 rounded-full px-2.5">
            Drive
          </Badge>
          <Icon
            icon={ChevronRightIcon}
            size={18}
            className="shrink-0 text-ink-3"
          />
        </Link>

        <p className="m-0 text-center">
          <Button variant="quiet-rush" asChild className={quiet}>
            <Link prefetch={linkPrefetch()} to={`${BOARD_PLAY_PATH}?learn=1`}>
              Explore the board
            </Link>
          </Button>
        </p>
      </div>
    </div>
  );
}
