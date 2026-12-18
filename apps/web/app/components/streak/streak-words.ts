/**
 * What the streak sheet says (`streak-sheet.tsx`), kept apart so it can be
 * tested and the sheet stays a component file.
 */
import {
  daysToFreeze,
  type liveStreak,
  MAX_FREEZES,
} from "~/lib/practice-streak";

type Live = ReturnType<typeof liveStreak>;

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** What the streak needs today, in one line. */
export function streakLine(live: Live): string {
  if (live.practisedToday) return "Kept for today. See you tomorrow.";
  if (live.frozenDays > 0) {
    return `A freeze covers the ${days(live.frozenDays)} you missed. One drive today keeps it.`;
  }
  if (live.days > 0)
    return "One drive or one lesson today, or it ends at midnight.";
  return "One drive or one lesson starts a streak.";
}

/** What the freezes say: how many, and how far the next one is. */
export function freezeLine(live: Live): string {
  if (live.freezes >= MAX_FREEZES) {
    return `${MAX_FREEZES} saved, the most you can hold.`;
  }
  return `Every 7 days in a row earns one: ${days(daysToFreeze(live.days))} to the next.`;
}

/**
 * The next milestone, counted from the next practice: today's when today is
 * still to keep, tomorrow's once it is kept.
 */
export function milestoneLine(
  live: Live,
  milestone: { target: number; left: number },
): string {
  const { target, left } = milestone;
  if (left === 1) {
    return live.practisedToday
      ? `Tomorrow is day ${target}`
      : `Today makes day ${target}`;
  }
  return `${days(left)} to ${target}`;
}
