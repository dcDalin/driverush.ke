/**
 * Today, for theory: the streak (and what keeps it), how ready the learner
 * is, and the plan to their NTSA test. On the course page and home, under
 * Continue. The daily goal is one lesson or one review: any practice keeps
 * the streak (`practice-streak.ts`), a freeze covers a missed day.
 *
 * The test date is the board's own record (`test-date.ts`), so a date given
 * on either course plans both; here the plan counts lessons. It is asked for
 * once the learner has finished three lessons or taken a road test.
 *
 * Read in the browser only (the stores live on the phone, and its words
 * follow today's date). Until then, for a learner who has finished a
 * lesson (known from the server), its place is held by a placeholder of
 * its size (`TheoryTodaySkeleton`), so nothing under it moves when it
 * lands (owner, 2026-12-05).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { FlameIcon, FreezeIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Progress } from "@workspace/ui/components/ui/progress";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { Reminder, TestDayPicker } from "~/components/board/test-card";
import { openStreakSheet } from "~/components/streak/streak-sheet-store";
import { THEORY_SKILLS } from "~/content/theory/skills";
import {
  lessonsFinishedOn,
  theoryReadiness,
} from "~/lib/lesson/theory-readiness";
import { useTheoryStore } from "~/lib/lesson/theory-store";
import { usePracticeStreak } from "~/lib/practice-streak";
import { today as todayKey, useTestRecord } from "~/lib/test-date";
import { planLine, planPromise, testPlan } from "~/lib/test-plan";

/** The card's frame, shared with its placeholder. */
const FRAME =
  "flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 text-left shadow-[0_3px_0_0_var(--color-paper-lip)]";

/** Lessons finished before the test date is asked for. */
export const ASK_DATE_AFTER_LESSONS = 3;

const SKILL_IDS = THEORY_SKILLS.map((s) => s.id);

const ASK_WORDS = "When is your NTSA test? We will plan your lessons to it.";
const READY_LINE = "Skills you have got right again and again, over days.";

function days(n: number) {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

export function TheoryToday({
  lessonsDone,
  lessonsTotal,
  className,
}: {
  lessonsDone: number;
  lessonsTotal: number;
  className?: string;
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const streak = usePracticeStreak();
  const skills = useTheoryStore((s) => s.skills);
  const lessons = useTheoryStore((s) => s.lessons);
  const roadTests = useTheoryStore((s) => s.roadTests);
  const [record, update] = useTestRecord();
  const [picked, setPicked] = React.useState("");
  const [said, setSaid] = React.useState<string | null>(null);

  if (!mounted) {
    // Before the browser has it: hold its place for a learner who has
    // begun. Whether it will ask for the test date (or show the plan) is
    // known from the record, which comes with the page.
    return lessonsDone > 0 ? (
      <TheoryTodaySkeleton
        className={className}
        freezes={(streak?.freezes ?? 0) > 0}
        plan={
          record?.date
            ? "line"
            : lessonsDone >= ASK_DATE_AFTER_LESSONS
              ? "ask"
              : null
        }
      />
    ) : null;
  }
  if (!streak || !record) return null;
  const started = lessonsDone > 0 || Object.keys(roadTests).length > 0;
  if (!started) return null;

  const now = todayKey();
  const ready = theoryReadiness(skills, SKILL_IDS);
  const plan = testPlan(
    record,
    lessonsDone,
    lessonsTotal,
    lessonsFinishedOn(lessons, now),
    now,
  );
  const line = planLine(plan, "lesson");
  const askDate =
    !record.date &&
    (lessonsDone >= ASK_DATE_AFTER_LESSONS ||
      Object.keys(roadTests).length > 0);

  const streakWords = streak.practisedToday
    ? "Today's done. See you tomorrow."
    : streak.frozenDays > 0
      ? `A freeze keeps the ${days(streak.frozenDays)} you missed. One lesson or one review today keeps the streak.`
      : streak.days > 0
        ? "Keep it alive: one lesson or one review today."
        : "One lesson or one review today starts a streak.";

  return (
    <section aria-label="Today" className={cn(FRAME, className)}>
      <div className="flex items-start gap-3">
        {/* The flame opens the streak sheet (the top bar's chip owns it). */}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Open your streak"
          onClick={() => openStreakSheet("theory_today")}
          className={cn(
            "size-10 shrink-0 rounded-full",
            streak.days > 0
              ? "text-rush-foreground bg-rush hover:bg-rush"
              : "bg-state-todo text-ink-2",
          )}
        >
          <Icon icon={FlameIcon} size={22} />
        </Button>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[17px] leading-tight font-bold">
            {streak.days > 0
              ? `${days(streak.days)} in a row`
              : "No streak yet"}
          </span>
          <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-3">
            {streakWords}
          </span>
          {streak.freezes > 0 ? (
            <span className="mt-1 flex items-center gap-1 text-[12.5px] font-semibold text-ink-2">
              <Icon icon={FreezeIcon} size={14} />
              {streak.freezes} {streak.freezes === 1 ? "freeze" : "freezes"}{" "}
              saved: each covers a missed day
            </span>
          ) : null}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-[13.5px]">
          <span className="font-semibold">Theory ready</span>
          <span className="font-display text-[17px] font-bold">{ready}%</span>
        </div>
        <Progress value={ready} aria-label={`Theory ready: ${ready}%`} />
        <span className="text-[12.5px] text-ink-3">{READY_LINE}</span>
      </div>

      {line ? (
        <div className="flex flex-col gap-1.5">
          <p className="m-0 text-[14px] font-semibold">{line}</p>
          <Reminder record={record} now={now} />
        </div>
      ) : askDate ? (
        <div className="flex flex-col gap-2">
          <p id="theory-test-ask" className="m-0 text-[14px] font-semibold">
            {ASK_WORDS}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <TestDayPicker
              id="theory-test-day"
              describedBy="theory-test-ask"
              day={picked}
              now={now}
              onPick={setPicked}
            />
            <Button
              type="button"
              size="sm"
              variant="ink"
              className="rounded-full"
              disabled={!picked}
              onClick={() => {
                const next = update({ date: picked, updatedAt: Date.now() });
                setSaid(
                  planPromise(
                    testPlan(
                      next,
                      lessonsDone,
                      lessonsTotal,
                      lessonsFinishedOn(lessons, now),
                      now,
                    ),
                    "lesson",
                  ),
                );
              }}
            >
              Plan it
            </Button>
          </div>
        </div>
      ) : null}
      {said ? <p className="m-0 text-[13.5px] text-ink-2">{said}</p> : null}
    </section>
  );
}

/**
 * "Today" before the browser has it, the size of the real card: the
 * streak (its flame, its line, its words, the freezes when
 * there are some), "Theory ready" with its bar (its words drawn for real),
 * then the plan or the test date question when the card will have one.
 */
function TheoryTodaySkeleton({
  freezes,
  plan,
  className,
}: {
  freezes: boolean;
  plan: "line" | "ask" | null;
  className?: string;
}) {
  return (
    <SkeletonGroup label="Loading today" className={cn(FRAME, className)}>
      <div aria-hidden className="flex items-start gap-3">
        <Skeleton className="size-10 shrink-0 rounded-full bg-line" />
        <span className="min-w-0 flex-1">
          {/* "3 days in a row" (17px, tight). */}
          <span className="flex h-[21.25px] items-center">
            <Skeleton className="h-4 w-32 rounded-full bg-line" />
          </span>
          {/* What keeps the streak (13.5px, snug): usually one line. */}
          <span className="mt-0.5 flex h-[18.56px] items-center">
            <Skeleton className="h-3 w-4/5 rounded-full bg-line" />
          </span>
          {freezes ? (
            <span className="mt-1 flex h-[18.75px] items-center">
              <Skeleton className="h-2.5 w-48 rounded-full bg-line" />
            </span>
          ) : null}
        </span>
      </div>

      <div aria-hidden className="flex flex-col gap-1.5">
        {/* The label and the percent (17px): one 25.5px row. */}
        <div className="flex h-[25.5px] items-center justify-between text-[13.5px]">
          <span className="font-semibold">Theory ready</span>
          <Skeleton className="h-4 w-10 rounded-full bg-line" />
        </div>
        {/* The bar: `Progress`'s own height. */}
        <Skeleton className="h-3 w-full rounded-full bg-line" />
        <span className="text-[12.5px] text-ink-3">{READY_LINE}</span>
      </div>

      {plan === "line" ? (
        <div aria-hidden className="flex flex-col gap-1.5">
          <span className="flex h-[21px] items-center">
            <Skeleton className="h-3.5 w-4/5 rounded-full bg-line" />
          </span>
          <span className="flex h-[36px] items-center">
            <Skeleton className="h-3 w-3/5 rounded-full bg-line" />
          </span>
        </div>
      ) : plan === "ask" ? (
        <div aria-hidden className="flex flex-col gap-2">
          <p className="m-0 text-[14px] font-semibold">{ASK_WORDS}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-11 w-48 rounded-xl bg-line" />
            <Skeleton className="h-9 w-[82px] rounded-full bg-line" />
          </div>
        </div>
      ) : null}
    </SkeletonGroup>
  );
}
