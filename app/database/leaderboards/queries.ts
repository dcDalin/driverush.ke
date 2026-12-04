/**
 * The leaderboards (owner, 2026-12-03): one board's top, where the
 * signed-in learner stands on it, and their school's board. Rows are a
 * rank, a name ("Mark K."), a school and points: the database never hands
 * out an id, an email or a full name (`leaderboard`, `my_leaderboard_rank`,
 * `my_leaderboard_school`). The guide: docs/leaderboards.md.
 */
import type { Board, MyRank, Period } from "~/lib/leaderboard/points";

import { orThrow } from "../result";
import type { TypedSupabaseClient } from "../types";

export type LeaderboardRow = {
  rank: number;
  name: string;
  /** Null: no school (shown "No school"). */
  school: string | null;
  points: number;
  isMe: boolean;
};

export type LeaderboardSchool = { id: string; name: string };

/** One board's top (at most 100). Guests may read the everyone and theory boards. */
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
    name: row.display_name,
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
