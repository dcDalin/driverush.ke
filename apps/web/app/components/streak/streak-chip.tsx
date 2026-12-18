/**
 * The streak in the top bar (owner, 2026-12-12: retention, the nudges'
 * twin): a flame and the days in a row, lit once the learner practised
 * today, grey until then, and glowing after 18:00 when the day is still to
 * save. A tap opens the streak sheet. Signed in only; it reads the phone's
 * streak store (`practice-streak.ts`), so it costs no request.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { FlameIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";

import { useSession } from "~/lib/auth/session";
import { useMe } from "~/lib/auth/use-me";
import { useStreakState } from "~/lib/practice-streak";

import { StreakSheet } from "./streak-sheet";
import { openStreakSheet } from "./streak-sheet-store";

/** From this hour a streak not yet kept today glows: the evening save. */
export const EVENING_HOUR = 18;

export function StreakChip({ className }: { className?: string }) {
  const me = useMe();
  const session = useSession();
  const streak = useStreakState();
  const signedIn = me != null || session.status === "signed-in";
  if (!signedIn) return null;
  // Before the browser has read the phone: the chip's shape, so the bar
  // does not move when the number lands.
  if (!streak) {
    return (
      <Skeleton
        aria-hidden
        className={cn("h-10 w-[58px] rounded-full bg-line", className)}
      />
    );
  }
  const { days, practisedToday } = streak.live;
  const atRisk =
    days > 0 && !practisedToday && new Date().getHours() >= EVENING_HOUR;
  const label = practisedToday
    ? `${days} days in a row, done today. Open your streak.`
    : days > 0
      ? `${days} days in a row, not kept today yet. Open your streak.`
      : "No streak yet. Open your streak.";
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={label}
        data-testid="streak-chip"
        data-state={practisedToday ? "kept" : atRisk ? "at-risk" : "open"}
        onClick={() => openStreakSheet("chip")}
        className={cn(
          "h-10 gap-1 rounded-full px-2.5 text-[15px] font-bold tabular-nums",
          className,
        )}
      >
        <Icon
          icon={FlameIcon}
          size={20}
          className={cn(
            practisedToday ? "text-rush" : "text-ink-3",
            atRisk && "dr-ember text-rush",
          )}
        />
        <span className={practisedToday ? "text-ink" : "text-ink-2"}>
          {days}
        </span>
      </Button>
      <StreakSheet saved={streak.saved} live={streak.live} />
    </>
  );
}
