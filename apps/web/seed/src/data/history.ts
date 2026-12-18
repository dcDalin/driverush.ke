/**
 * Six months of the past (owner, 2026-12-03: the value dashboards need
 * history to show): learners who joined each school over the last half
 * year, bought DriveRush's own pass, or signed up and only looked. Fixed
 * lists and a fixed spread, so every run gives the same people and the same
 * charts. Emails end in `.test`.
 */
import { FIRST, LAST } from "./big-schools";

/** Learners who joined each school by paying it, spread over 180 days. */
export const HISTORY_SCHOOLS: { slug: string; learners: number }[] = [
  { slug: "heltz", learners: 26 },
  { slug: "topgear", learners: 20 },
  { slug: "blixen", learners: 24 },
  { slug: "aa", learners: 22 },
  { slug: "petanns", learners: 12 },
  { slug: "stega", learners: 18 },
];

/** Learners who bought DriveRush's own pass, spread over 180 days. */
export const OWN_PASSES = 36;
/** Of them, every n-th came through a friend's invite link. */
export const REFERRED_EVERY = 3;
/** Learners who signed up in the last 90 days and have not paid. */
export const FREE_LEARNERS = 44;

/** A pass's days (a calendar month, owner 2026-12-06), and the oldest history. */
export const PASS_DAYS = 30;
export const HISTORY_DAYS = 180;

/**
 * How many days ago the k-th of n joined: spread over HISTORY_DAYS, more of
 * them lately (a growing school), the newest two days ago.
 */
export function joinedDaysAgo(k: number, n: number, span = HISTORY_DAYS) {
  const older = 1 - (k + 0.5) / n;
  return 2 + Math.floor((span - 2) * older ** 1.6);
}

/** A fixed name for the k-th person of a list. */
export function historyName(k: number, salt: number) {
  const first = FIRST[(k * 5 + salt * 3) % FIRST.length]!;
  const last = LAST[(k * 7 + salt) % LAST.length]!;
  return { first, name: `${first} ${last}` };
}

/** How the k-th learner of a school came: mostly invited, some by its code, some with a class. */
export function historySource(k: number): "invite" | "bulk" | "school_code" {
  if (k % 5 === 2) return "school_code";
  if (k % 7 === 3) return "bulk";
  return "invite";
}

/** Which of a school's open branches the k-th learner joined: uneven, as real branches are. */
export function historyBranch(k: number, branches: number) {
  const used = Math.min(branches, 5);
  return [0, 0, 0, 1, 1, 2, 0, 3, 1, 4][k % 10]! % used;
}

/** Practice sessions: some learners keep at it, some stop, a few never start. */
export function historySessions(k: number) {
  return [6, 3, 0, 9, 2, 5, 12, 1, 4, 7][k % 10]!;
}

/** Where a learner was shown an offer. */
export const HISTORY_SURFACES = [
  "board_wall",
  "level_done",
  "lesson_wall",
  "streak",
  "signs_limit",
  "chapter_done",
  "invite",
] as const;
