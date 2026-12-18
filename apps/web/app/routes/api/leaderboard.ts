/**
 * `/api/leaderboard?board=&period=&school=&limit=`: one board's top, for a
 * part of a page that is not the leaderboard itself (the school overview's
 * "Top of the class this week"). The database decides who may read a
 * school's board (its owner and admins, its current students, staff); a
 * refusal is an empty list here. A resource route: no page of its own.
 */
import { data } from "react-router";
import { z } from "zod";

import {
  getLeaderboard,
  type LeaderboardRow,
} from "~/database/leaderboards/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { BOARDS, PERIODS } from "~/lib/leaderboard/points";

import type { Route } from "./+types/leaderboard";

const QuerySchema = z.object({
  board: z.enum(BOARDS).catch("all"),
  period: z.enum(PERIODS).catch("week"),
  school: z.uuid().optional().catch(undefined),
  limit: z.coerce.number().int().min(1).max(50).catch(10),
});

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  headers.set("Cache-Control", "private, no-store");
  const q = QuerySchema.parse(Object.fromEntries(url.searchParams));
  let rows: LeaderboardRow[] = [];
  let refused = false;
  try {
    rows = await getLeaderboard(supabase, {
      board: q.board,
      period: q.period,
      schoolId: q.school ?? null,
      limit: q.limit,
    });
  } catch {
    refused = true;
  }
  return data({ rows, refused }, { headers });
}
