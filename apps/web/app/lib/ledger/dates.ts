/**
 * Dates the books speak: Nairobi days as YYYY-MM-DD, months as their first
 * day. Shared by the console's Finance pages and a school's Money page.
 */
import { kenyaDates } from "~/lib/kenya-dates";
const DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in Nairobi, YYYY-MM-DD. */
export function today(now = Date.now()) {
  return DAY.format(new Date(now));
}

/** The first and last day of the month a day (or YYYY-MM) is in. */
export function monthRange(day: string) {
  const [y, m] = day.slice(0, 7).split("-").map(Number) as [number, number];
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { first, last };
}

/** A YYYY-MM from the address, else this month. */
export function monthParam(value: string | null, now = Date.now()) {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ? value
    : today(now).slice(0, 7);
}

/** A YYYY-MM-DD from the address, else the fallback. */
export function dayParam(value: string | null, fallback: string) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
}

/**
 * The instant a Nairobi day (YYYY-MM-DD) starts, as ISO (Kenya keeps UTC+3
 * all year): a day's or month's window for the database.
 */
export function nairobiStart(day: string) {
  return new Date(`${day}T00:00:00+03:00`).toISOString();
}

/** The instant after a Nairobi day (YYYY-MM-DD) ends. */
export function nairobiEnd(day: string) {
  return new Date(Date.parse(nairobiStart(day)) + 86_400_000).toISOString();
}

/** The month before a YYYY-MM. */
export function previousMonth(month: string) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const SAID = kenyaDates({
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const MONTH_SAID = kenyaDates({
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

/** "28 Nov 2026" from YYYY-MM-DD. */
export const daySaid = (day: string) =>
  SAID.format(new Date(`${day}T00:00:00Z`));
/** "November 2026" from YYYY-MM or YYYY-MM-DD. */
export const monthSaid = (month: string) =>
  MONTH_SAID.format(new Date(`${month.slice(0, 7)}-01T00:00:00Z`));

/**
 * Kenya's public holidays on a fixed day (MM-DD): New Year, Labour,
 * Madaraka, Mazingira, Mashujaa, Jamhuri, Christmas and Boxing Day. Those
 * that move (Easter, Eid) are not here, which is why a payout day is said
 * as "around".
 */
const FIXED_HOLIDAYS = new Set([
  "01-01",
  "05-01",
  "06-01",
  "10-10",
  "10-20",
  "12-12",
  "12-25",
  "12-26",
]);

/** A working day in Kenya: Monday to Friday, not a fixed public holiday. */
export function isWorkingDay(day: string) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !FIXED_HOLIDAYS.has(day.slice(5));
}

/**
 * When Paystack should pay a payment of `day` to the bank: two working days
 * later (owner, 2026-12-15; Paystack's schedule on the account), so a
 * Friday's payment is paid on Tuesday.
 */
export function payoutDue(day: string, workingDays = 2) {
  let at = new Date(`${day}T00:00:00Z`);
  let left = workingDays;
  while (left > 0) {
    at = new Date(at.getTime() + 86_400_000);
    if (isWorkingDay(at.toISOString().slice(0, 10))) left -= 1;
  }
  return at.toISOString().slice(0, 10);
}

const WEEKDAY_SAID = kenyaDates({
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});
/** Weekday and day: "Tue 15 Dec". */
export const weekdaySaid = (day: string) =>
  WEEKDAY_SAID.format(new Date(`${day}T00:00:00Z`));
