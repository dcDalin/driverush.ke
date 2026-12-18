/**
 * The sign trainers' daily rounds (owner, 2026-12-03): without a pass, a
 * learner plays 3 rounds a day in each trainer (the Pelican chart, 3D
 * signs). The sign pages, the chart page and the guides stay free.
 *
 * A round is a run started (a round of ten, the whole chart, a drill);
 * resuming a saved run is not a new one. The day is Kenya's
 * (Africa/Nairobi, as `kenyaDay` in `daily-drive.ts`), so the rounds come back at midnight in
 * Nairobi whatever the phone's own clock zone.
 *
 * Counted in each trainer's own progress store (`driverush:pelican`,
 * `driverush:signs3d`, field `rounds`), which syncs to the account's
 * `learner_progress` like the rest; two phones on the same day keep the
 * higher count (`mergeRounds`, used by `progress/merge.ts`). The rounds
 * are also kept on the phone (`DEVICE_KEY`), which survives a sign-out
 * clearing the stores, and the higher of the two counts.
 *
 * Pure: the trainers ask it through `use-sign-rounds.ts`.
 */
/** Nairobi is UTC+3 all year (no summer time). */
const NAIROBI_MS = 3 * 60 * 60 * 1000;

/** The day in Kenya (`YYYY-MM-DD`) at `now`. */
export function kenyaDay(now: number): string {
  return new Date(now + NAIROBI_MS).toISOString().slice(0, 10);
}

/** Rounds a day in each trainer without a pass. */
export const FREE_SIGN_ROUNDS = 3;

export type SignTrainer = "pelican" | "signs3d";

/** Every trainer counted this way: the sign trainers and the theory drill (owner, 2026-12-13). */
export type RoundsTrainer = SignTrainer | "theory-drill";

/** Rounds started on one Kenyan day. */
export type DayRounds = { day: string; count: number };

/** Kept on the phone too, per trainer: it outlives a sign-out's clearing. */
export const DEVICE_KEY = (trainer: RoundsTrainer) =>
  `driverush:sign-rounds:${trainer}`;

const isRounds = (v: unknown): v is DayRounds =>
  v !== null &&
  typeof v === "object" &&
  typeof (v as DayRounds).day === "string" &&
  typeof (v as DayRounds).count === "number" &&
  Number.isFinite((v as DayRounds).count);

/** Rounds started today (Kenya), from a saved count of any day. */
export function roundsToday(rounds: unknown, now = Date.now()): number {
  if (!isRounds(rounds)) return 0;
  return rounds.day === kenyaDay(now) ? Math.max(0, rounds.count) : 0;
}

/** The count after one more round started now. */
export function addRound(rounds: unknown, now = Date.now()): DayRounds {
  return { day: kenyaDay(now), count: roundsToday(rounds, now) + 1 };
}

/** Rounds left today; `Infinity` with a pass. */
export function roundsLeft(used: number, full: boolean): number {
  return full ? Number.POSITIVE_INFINITY : Math.max(0, FREE_SIGN_ROUNDS - used);
}

/**
 * Two phones' counts made into one: the later day's, and on the same day
 * the higher. Order-free and idempotent, as every merge rule
 * (`progress/merge.ts`).
 */
export function mergeRounds(a: unknown, b: unknown): DayRounds | undefined {
  const x = isRounds(a) ? a : undefined;
  const y = isRounds(b) ? b : undefined;
  if (!x || !y) return x ?? y;
  if (x.day !== y.day) return x.day > y.day ? x : y;
  return { day: x.day, count: Math.max(x.count, y.count) };
}

/** When the next rounds come: Kenya's next midnight, as a time. */
export function nextRoundsAt(now = Date.now()): number {
  const day = kenyaDay(now);
  // Midnight in Nairobi (UTC+3) is 21:00 UTC the day before.
  return Date.parse(`${day}T00:00:00+03:00`) + 86_400_000;
}
