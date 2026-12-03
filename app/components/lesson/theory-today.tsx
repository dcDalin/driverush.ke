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
 * Read in the browser only (the page is drawn for a new guest first).
 */
import * as React from "react";

import { Reminder, TestDayPicker } from "~/components/board/test-card";
import { Icon } from "~/components/brand/icon";
import { FlameIcon, FreezeIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { THEORY_SKILLS } from "~/content/theory/skills";
import { useSession } from "~/lib/auth/session";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import {
  lessonsFinishedOn,
  theoryReadiness,
} from "~/lib/lesson/theory-readiness";
import { useTheoryStore } from "~/lib/lesson/theory-store";
import { usePracticeStreak } from "~/lib/practice-streak";
import { GUEST_PROGRESS_KEPT } from "~/lib/progress/guest-visit";
import { today as todayKey, useTestRecord } from "~/lib/test-date";
import { planLine, planPromise, testPlan } from "~/lib/test-plan";
import { cn } from "~/lib/utils";

/** Lessons finished before the test date is asked for. */
export const ASK_DATE_AFTER_LESSONS = 3;

const SKILL_IDS = THEORY_SKILLS.map((s) => s.id);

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
  const session = useSession();
  const showSignIn = useSignInSheet((s) => s.show);
  const [picked, setPicked] = React.useState("");
  const [said, setSaid] = React.useState<string | null>(null);

  if (!mounted || !streak || !record) return null;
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
  const guest = session.status === "signed-out" && !GUEST_PROGRESS_KEPT;

  const streakWords = streak.practisedToday
    ? "Today's done. See you tomorrow."
    : streak.frozenDays > 0
      ? `A freeze keeps the ${days(streak.frozenDays)} you missed. One lesson or one review today keeps the streak.`
      : streak.days > 0
        ? "Keep it alive: one lesson or one review today."
        : "One lesson or one review today starts a streak.";

  return (
    <section
      aria-label="Today"
      className={cn(
        "flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 text-left shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full",
            streak.days > 0
              ? "text-rush-foreground bg-rush"
              : "bg-state-todo text-ink-2",
          )}
        >
          <Icon icon={FlameIcon} size={22} />
        </span>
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
        <span className="text-[12.5px] text-ink-3">
          Skills you have got right again and again, over days.
        </span>
      </div>

      {line ? (
        <div className="flex flex-col gap-1.5">
          <p className="m-0 text-[14px] font-semibold">{line}</p>
          <Reminder record={record} now={now} />
        </div>
      ) : askDate ? (
        <div className="flex flex-col gap-2">
          <p id="theory-test-ask" className="m-0 text-[14px] font-semibold">
            When is your NTSA test? We will plan your lessons to it.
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

      {guest && streak.days > 0 ? (
        <div className="flex items-center gap-3 rounded-2xl bg-paper-2 px-4 py-3">
          <span className="min-w-0 flex-1 text-[13px] leading-snug text-ink-2">
            This visit only: sign in to keep your streak and your mistakes for
            tomorrow.
          </span>
          <Button
            type="button"
            size="sm"
            variant="paper"
            className="shrink-0 rounded-full"
            onClick={() => showSignIn("save-progress")}
          >
            Sign in
          </Button>
        </div>
      ) : null}
    </section>
  );
}
