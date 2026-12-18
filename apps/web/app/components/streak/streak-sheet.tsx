/**
 * The streak sheet (owner, 2026-12-12): the streak as a thing to keep. The
 * big number and the best, this week day by day (done, a freeze, missed,
 * today still to fill), the freezes saved and when the next one comes, the
 * next streak worth reaching, and one button into the next drive
 * (`/go/drive`). A bottom sheet on a phone, the same card on a wide screen.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { FlameIcon, FreezeIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Progress } from "@workspace/ui/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@workspace/ui/components/ui/sheet";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { PushOptIn } from "~/components/push/push-opt-in";
import { analytics } from "~/lib/analytics";
import {
  type liveStreak,
  MAX_FREEZES,
  nextMilestone,
  type PracticeStreak,
  type StripDay,
  weekStrip,
} from "~/lib/practice-streak";

import { closeStreakSheet, useStreakSheetOpen } from "./streak-sheet-store";
import { freezeLine, milestoneLine, streakLine } from "./streak-words";

type Live = ReturnType<typeof liveStreak>;

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

export function StreakSheet({
  saved,
  live,
}: {
  saved: PracticeStreak | null;
  live: Live;
}) {
  const surface = useStreakSheetOpen();
  React.useEffect(() => {
    if (!surface) return;
    analytics.streakSheetOpened({
      surface,
      days: live.days,
      practised_today: live.practisedToday,
      freezes: live.freezes,
    });
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surface]);
  const strip = React.useMemo(() => weekStrip(saved), [saved]);
  const milestone = nextMilestone(live.days);
  const best = Math.max(saved?.best ?? 0, live.days);

  return (
    <Sheet
      open={surface != null}
      onOpenChange={(open) => (open ? undefined : closeStreakSheet())}
    >
      <SheetContent
        side="bottom"
        data-testid="streak-sheet"
        className="mx-auto w-full max-w-md md:bottom-6 md:rounded-3xl"
      >
        <div className="flex flex-col gap-5 overflow-y-auto px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-4">
            <span
              className={cn(
                "grid size-16 shrink-0 place-items-center rounded-full",
                live.practisedToday
                  ? "raised bg-rush text-primary-foreground lip-rush"
                  : "bg-state-todo text-ink-3",
              )}
            >
              <Icon icon={FlameIcon} size={34} />
            </span>
            <div className="min-w-0">
              <SheetTitle className="font-display text-[28px] leading-none font-bold tabular-nums">
                {days(live.days)}
                <span className="sr-only"> in a row</span>
              </SheetTitle>
              <p className="m-0 mt-1 text-[13px] font-semibold text-ink-3">
                in a row · Best: {days(best)}
              </p>
            </div>
          </div>

          <SheetDescription className="text-[14.5px] leading-snug text-ink-2">
            {streakLine(live)}
          </SheetDescription>

          <WeekStrip strip={strip} />

          <div className="flex items-start gap-3 rounded-2xl bg-paper-2 p-3.5">
            <span className="flex shrink-0 gap-1 pt-0.5" aria-hidden>
              {Array.from({ length: MAX_FREEZES }, (_, i) => (
                <Icon
                  key={i}
                  icon={FreezeIcon}
                  size={20}
                  className={
                    i < live.freezes
                      ? "text-state-now"
                      : "text-ink-4 opacity-40"
                  }
                />
              ))}
            </span>
            <span className="min-w-0 text-[13px] leading-snug">
              <span className="block font-semibold text-ink">
                {live.freezes === 0
                  ? "No freezes saved"
                  : `${live.freezes} ${live.freezes === 1 ? "freeze" : "freezes"} saved`}
              </span>
              <span className="block text-ink-3">
                A freeze covers a day you miss. {freezeLine(live)}
              </span>
            </span>
          </div>

          {milestone ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="font-semibold">
                  {milestoneLine(live, milestone)}
                </span>
                <span className="text-ink-3 tabular-nums">
                  {live.days} of {milestone.target}
                </span>
              </div>
              <Progress
                showTicks={false}
                aria-label={`Days to a ${milestone.target}-day streak`}
                value={
                  ((live.days - milestone.from) /
                    (milestone.target - milestone.from)) *
                  100
                }
              />
            </div>
          ) : (
            <p className="m-0 text-[13px] font-semibold text-ink-2">
              Past 30 days in a row. You are the streak now.
            </p>
          )}

          {live.practisedToday ? (
            <Button variant="paper" size="xl" asChild>
              <Link to="/go/drive" onClick={closeStreakSheet}>
                Drive one more
              </Link>
            </Button>
          ) : (
            <Button variant="rush" size="xl" asChild>
              <Link to="/go/drive" onClick={closeStreakSheet}>
                {live.days > 0 ? "Keep it going" : "Start a streak"}
              </Link>
            </Button>
          )}
          <PushOptIn surface="streak_sheet" variant="row" />
        </div>
      </SheetContent>
    </Sheet>
  );
}

const STRIP_WORDS: Record<StripDay["state"], string> = {
  done: "practised",
  frozen: "covered by a freeze",
  today: "today, not yet",
  missed: "missed",
  later: "still to come",
};

/** This week, Monday to Sunday. */
export function WeekStrip({ strip }: { strip: StripDay[] }) {
  return (
    <ol
      aria-label="This week"
      className="m-0 grid list-none grid-cols-7 gap-1 p-0"
      data-testid="streak-week"
    >
      {strip.map((d) => (
        <li
          key={d.day}
          data-state={d.state}
          className="flex flex-col items-center gap-1"
        >
          <span
            className={cn(
              "grid size-9 place-items-center rounded-full",
              d.state === "done" && "bg-rush text-primary-foreground",
              d.state === "frozen" && "bg-state-now-soft text-state-now",
              d.state === "today" &&
                "border-2 border-dashed border-rush text-rush",
              d.state === "missed" && "bg-state-todo text-ink-4",
              d.state === "later" && "border border-line text-ink-4",
            )}
          >
            {d.state === "done" || d.state === "today" ? (
              <Icon icon={FlameIcon} size={18} />
            ) : d.state === "frozen" ? (
              <Icon icon={FreezeIcon} size={18} />
            ) : null}
          </span>
          <span className="text-[11px] font-semibold text-ink-3" aria-hidden>
            {d.letter}
          </span>
          <span className="sr-only">
            {new Date(`${d.day}T12:00:00`).toLocaleDateString("en-KE", {
              weekday: "long",
            })}
            : {STRIP_WORDS[d.state]}
          </span>
        </li>
      ))}
    </ol>
  );
}
