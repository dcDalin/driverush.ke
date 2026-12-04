/**
 * The leaderboards (owner, 2026-12-03): one board's top, where the
 * signed-in learner stands on it, and their school's board. Rows are a
 * rank, a username (owner, 2026-12-04; masked "m****" when the learner's
 * profile is private), a school and points: the database never hands out
 * an id or an email, and a full name only to DriveRush staff and a school's
 * own people on its board (`leaderboard`, `my_leaderboard_rank`,
 * `my_leaderboard_school`). The guide: docs/leaderboards.md.
 */
import type { Board, MyRank, Period } from "~/lib/leaderboard/points";

import { orThrow } from "../result";
import type { TypedSupabaseClient } from "../types";

export type LeaderboardRow = {
  rank: number;
  /** The username, or its mask ("m****") when `masked`. */
  username: string;
  /** A private learner the caller may not see: a lock, no link. */
  masked: boolean;
  isPrivate: boolean;
  /** Only for staff and a school's people on its own board. */
  fullName: string | null;
  /** Null: no school (shown "No school"). */
  school: string | null;
  points: number;
  isMe: boolean;
};

export type LeaderboardSchool = { id: string; name: string };

/** One board's top (at most 100). Signed in only. */
export async function getLeaderboard(
  supabase: TypedSupabaseClient,
  {
    board,
    period,
    schoolId = null,
    limit = 50,
  }: {
    board: Board;
    period: Period;
    schoolId?: string | null;
    limit?: number;
  },
): Promise<LeaderboardRow[]> {
  const rows = orThrow(
    await supabase.rpc("leaderboard", {
      p_board: board,
      p_period: period,
      p_limit: limit,
      ...(schoolId ? { p_school_id: schoolId } : {}),
    }),
  );
  return rows.map((row) => ({
    rank: row.rank,
    username: row.username,
    masked: row.masked,
    isPrivate: row.is_private,
    fullName: (row.full_name as string | null) ?? null,
    school: (row.school_name as string | null) ?? null,
    points: row.points,
    isMe: row.is_me,
  }));
}

/** Where the signed-in learner stands on one board (always an answer). */
export async function getMyLeaderboardRank(
  supabase: TypedSupabaseClient,
  {
    board,
    period,
    schoolId = null,
  }: { board: Board; period: Period; schoolId?: string | null },
): Promise<MyRank> {
  const rows = orThrow(
    await supabase.rpc("my_leaderboard_rank", {
      p_board: board,
      p_period: period,
      ...(schoolId ? { p_school_id: schoolId } : {}),
    }),
  );
  const row = rows[0];
  return {
    rank: (row?.rank as number | null | undefined) ?? null,
    points: row?.points ?? 0,
    pointsToNext: (row?.points_to_next as number | null | undefined) ?? null,
    nextRank: (row?.next_rank as number | null | undefined) ?? null,
    listed: row?.listed ?? false,
    entrants: row?.entrants ?? 0,
  };
}

/** The school whose board the signed-in learner is on, or null. */
export async function getMyLeaderboardSchool(
  supabase: TypedSupabaseClient,
): Promise<LeaderboardSchool | null> {
  const rows = orThrow(await supabase.rpc("my_leaderboard_school"));
  const row = rows[0];
  return row ? { id: row.school_id, name: row.school_name } : null;
}
