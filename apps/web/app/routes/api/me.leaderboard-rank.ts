/**
 * `/api/me/leaderboard-rank`: where the signed-in learner stands on the
 * everyone board this week, for the end card's "You moved up to #12 this
 * week" (`RankMoveLine`). A resource route: no page of its own.
 *
 * It always answers: signed out, or the database out of reach, is no rank
 * (the card says nothing), never a 401 or an error.
 */
import { data } from "react-router";

import { getMyLeaderboardRank } from "~/database/leaderboards/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { pointsWeek } from "~/lib/leaderboard/points";

import type { Route } from "./+types/me.leaderboard-rank";

export async function loader({ request }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  headers.set("Cache-Control", "private, no-store");
  let rank: number | null = null;
  if (caller.signedIn) {
    try {
      rank = (
        await getMyLeaderboardRank(supabase, { board: "all", period: "week" })
      ).rank;
    } catch {
      // Out of reach: no line on the card.
    }
  }
  return data({ week: pointsWeek(), rank }, { headers });
}
