/**
 * The weekly hours formula's arithmetic (owner, 2026-12-18;
 * docs/live/economics.md), the app's mirror of `private.live_hours`, which
 * the database runs for every school (`private.live_allowance`). The parity
 * test (`test/db/live-allowance.test.ts`) keeps them saying the same.
 *
 * From a week's live money L and its active students N: the budget
 * B = s × L (to the cent), the learner-hours S = B ÷ c, the seats
 * min(N, cap), the class-hours H = S ÷ seats, at least the minimum once
 * there is live money, and H shown rounded down to the half hour.
 */
export type LiveFormula = {
  /** s: the share of the live money spent on hours (0.5 is half). */
  spendShare: number;
  /** c: what one learner-hour costs DriveRush, KES. */
  learnerHourKes: number;
  /** The largest class. */
  maxLearners: number;
  /** The fewest class-hours a week a school with live money gets. */
  minWeeklyClassHours: number;
};

export type LiveHours = {
  budgetKes: number;
  learnerHours: number;
  seats: number;
  classHours: number;
  classHoursShown: number;
};

/** Rounds to 2 decimals the way Postgres's round(numeric, 2) does (half up). */
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function liveHours(
  liveMoneyKes: number,
  activeStudents: number,
  f: LiveFormula,
): LiveHours {
  const money = Math.max(liveMoneyKes, 0);
  const seats = Math.min(
    Math.max(Math.floor(activeStudents), 0),
    f.maxLearners,
  );
  const budgetKes = round2(f.spendShare * money);
  let learnerHours = budgetKes / f.learnerHourKes;
  let classHours = seats === 0 ? 0 : learnerHours / seats;
  if (money > 0 && seats > 0 && classHours < f.minWeeklyClassHours) {
    classHours = f.minWeeklyClassHours;
    learnerHours = f.minWeeklyClassHours * seats;
  }
  return {
    budgetKes,
    learnerHours: round2(learnerHours),
    seats,
    classHours: round2(classHours),
    // A hair over the half hour so 4.9999... from floating point still reads 5.
    classHoursShown: Math.floor(classHours * 2 + 1e-9) / 2,
  };
}

/** Weeks in a month, on average (365.25 ÷ 12 ÷ 7). */
export const WEEKS_IN_A_MONTH = 4.345;

/**
 * The short form (economics.md): class-hours a week a school gets when
 * every pass is `priceKes` at `livePercent`, for up to `maxLearners`
 * students (N cancels out). For the su's settings page.
 */
export function weeklyHoursAt(
  priceKes: number,
  livePercent: number,
  f: LiveFormula,
): number {
  const students = f.maxLearners;
  const livePart = Math.floor((priceKes * livePercent) / 100);
  return liveHours((students * livePart) / WEEKS_IN_A_MONTH, students, f)
    .classHoursShown;
}

/** "5 hours", "1 hour", "2.5 hours". */
export function hoursSaid(hours: number): string {
  const n = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return `${n} ${hours === 1 ? "hour" : "hours"}`;
}
