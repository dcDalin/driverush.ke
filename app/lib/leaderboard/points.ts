/**
 * Points and the leaderboards' words (owner, 2026-12-03). Every 1% scored
 * on a driving level or a theory lesson is 10 points; a new best adds only
 * the difference, to the week it was earned in (from Monday, Nairobi). The
 * database keeps them (`private.score_points`, `private.raise_points` in
 * supabase/schemas/leaderboards/functions/points.sql); the guide is
 * docs/leaderboards.md.
 */
import { scorePercent } from "~/lib/board/score";

/**
 * The boards a learner can look at, and the time they cover. `practice`
 * (owner, 2026-12-13) ranks minutes on the sign trainers and the theory
 * drill, not points: its own scale, never in the total.
 */
export const BOARDS = ["board", "theory", "all", "practice"] as const;
export type Board = (typeof BOARDS)[number];
export const PERIODS = ["week", "all"] as const;
export type Period = (typeof PERIODS)[number];

/** The tabs of `/leaderboard`, and the board each one ranks. */
export const LEADERBOARD_TABS = [
  { value: "everyone", label: "Everyone", board: "all" },
  { value: "school", label: "My school", board: "all" },
  { value: "theory", label: "Theory", board: "theory" },
  { value: "practice", label: "Practice", board: "practice" },
] as const;
export type LeaderboardTab = (typeof LEADERBOARD_TABS)[number]["value"];

export const POINTS_RULE =
  "Every 1% you score on a level or lesson is 10 points; a new best adds the difference.";

export const PRACTICE_RULE =
  "Practice counts the minutes you spend naming signs and answering the theory drill.";

/** A driving task's points: its 0 to 1,000 score, to the percent, times 10. */
export function drivePoints(score: number): number {
  return scorePercent(score) * 10;
}

/** A lesson's points: its 0 to 100 score times 10. */
export function lessonPoints(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score))) * 10;
}

/** Points as a number people read: "1,240". */
export function formatPoints(points: number): string {
  return points.toLocaleString("en-KE");
}

/** "points" or "point". */
export function pointsWord(points: number): string {
  return points === 1 ? "point" : "points";
}

/** What a board counts, for a number on it: "points" or "minutes". */
export function scoreWord(board: Board, n: number): string {
  if (board === "practice") return n === 1 ? "minute" : "minutes";
  return pointsWord(n);
}

export type MyRank = {
  rank: number | null;
  points: number;
  pointsToNext: number | null;
  nextRank: number | null;
  listed: boolean;
  entrants: number;
};

/**
 * The line pinned under a board for the learner: where they stand and what
 * the next rank needs. "You're #128 this week, 340 points behind #127."
 */
export function myRankLine(
  me: MyRank,
  period: Period,
  board: Board = "all",
): string {
  const when = period === "week" ? " this week" : "";
  if (me.rank === null) {
    if (board === "practice")
      return period === "week"
        ? "No practice yet this week. Name some signs or run the theory drill."
        : "No practice yet. Name some signs or run the theory drill.";
    return period === "week"
      ? "No points yet this week. Beat a best score to get on the board."
      : "No points yet. Pass a level or finish a lesson to get on the board.";
  }
  if (me.rank === 1) return `You're #1${when}. Keep it.`;
  if (me.pointsToNext === null || me.nextRank === null)
    return `You're #${me.rank}${when}.`;
  return `You're #${me.rank}${when}, ${formatPoints(me.pointsToNext)} ${scoreWord(board, me.pointsToNext)} behind #${me.nextRank}.`;
}

/** The end card's line when a drive or lesson moved the learner up this week. */
export function movedUpLine(rank: number): string {
  return `You moved up to #${rank} this week`;
}

/**
 * Whether a learner moved up this week, from the rank they had before (kept
 * on the phone) and the one they have now. A new week starts over.
 */
export function movedUp(
  before: { week: string; rank: number } | null,
  now: { week: string; rank: number | null },
): boolean {
  return (
    before !== null &&
    now.rank !== null &&
    before.week === now.week &&
    now.rank < before.rank
  );
}

/** The Monday (Nairobi) of the week a moment falls in, as YYYY-MM-DD. */
export function pointsWeek(at: Date = new Date()): string {
  // Nairobi is UTC+3 all year.
  const nairobi = new Date(at.getTime() + 3 * 3_600_000);
  const day = (nairobi.getUTCDay() + 6) % 7; // Monday 0
  const monday = new Date(nairobi.getTime() - day * 86_400_000);
  return monday.toISOString().slice(0, 10);
}
