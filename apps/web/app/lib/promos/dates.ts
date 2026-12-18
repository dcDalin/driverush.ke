/**
 * A promotion runs on Kenyan calendar days: the console's form takes a first
 * and a last day, the database keeps `[starts_at, ends_at)` as moments
 * (Kenya is UTC+3 all year, no daylight saving).
 */
const KENYA = "+03:00";
const DAY_MS = 86_400_000;

/** The moment a Kenyan day starts: `2026-12-03` is 2026-12-02T21:00Z. */
export function dayStart(day: string): string {
  return new Date(`${day}T00:00:00${KENYA}`).toISOString();
}

/** `ends_at` for a last day: the start of the day after it, or null. */
export function endsAtFor(lastDay: string): string | null {
  if (!lastDay) return null;
  return new Date(Date.parse(dayStart(lastDay)) + DAY_MS).toISOString();
}

/** The Kenyan calendar day of a moment. */
export function kenyaDay(moment: string | Date): string {
  const at = typeof moment === "string" ? Date.parse(moment) : moment.getTime();
  return new Date(at + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** The last day shown for an `ends_at` (the day before it), or "". */
export function lastDayOf(endsAt: string | null): string {
  if (!endsAt) return "";
  return kenyaDay(new Date(Date.parse(endsAt) - 1));
}

/** Shown now: switched on, not archived and inside its dates. */
export function isShownNow(
  promo: {
    active: boolean;
    archived_at: string | null;
    starts_at: string;
    ends_at: string | null;
  },
  now = Date.now(),
): boolean {
  return (
    promo.active &&
    !promo.archived_at &&
    Date.parse(promo.starts_at) <= now &&
    (!promo.ends_at || Date.parse(promo.ends_at) > now)
  );
}
