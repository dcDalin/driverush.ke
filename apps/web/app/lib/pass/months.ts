/**
 * How a pass's length is said (owner, 2026-12-06: every pass is a calendar
 * month or three, never days): "a month", "3 months".
 */
export function passLength(months: number): string {
  return months === 1 ? "a month" : `${months} months`;
}

/** The pass's name by its length: "1 month", "3 months". */
export function passLengthTitle(months: number): string {
  return months === 1 ? "1 month" : `${months} months`;
}

/** Whole days until an instant, at least 1 ("3 days", "1 day"). */
export function daysLeftSaid(iso: string, now: number): string {
  const n = Math.max(1, Math.ceil((Date.parse(iso) - now) / 86_400_000));
  return n === 1 ? "1 day" : `${n} days`;
}
