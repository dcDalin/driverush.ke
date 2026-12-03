/**
 * The signed-in learner's leaderboard settings (owner, 2026-12-03): the
 * name the boards show and the switch that hides them. Read with
 * `my_leaderboard_settings`, changed only through
 * `set_my_leaderboard_settings` (no client writes either column directly).
 */
import { orThrow, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

export type LeaderboardSettings = {
  /** The name they wrote; null when they use the default. */
  displayName: string | null;
  /** The default: first name and the surname's initial, or null. */
  defaultName: string | null;
  /** What the boards show. */
  shownName: string;
  visible: boolean;
};

export async function getMyLeaderboardSettings(
  supabase: TypedSupabaseClient,
): Promise<LeaderboardSettings> {
  const rows = orThrow(await supabase.rpc("my_leaderboard_settings"));
  const row = rows[0];
  return {
    displayName: (row?.display_name as string | null | undefined) ?? null,
    defaultName: (row?.default_name as string | null | undefined) ?? null,
    shownName: row?.shown_name ?? "Learner",
    visible: row?.leaderboard_visible ?? true,
  };
}

/** A new name ("" goes back to the default). */
export async function setMyDisplayName(
  supabase: TypedSupabaseClient,
  name: string,
) {
  return toResult(
    await supabase.rpc("set_my_leaderboard_settings", { p_display_name: name }),
  );
}

/** Shown on the leaderboards, or hidden. */
export async function setMyLeaderboardVisible(
  supabase: TypedSupabaseClient,
  visible: boolean,
) {
  return toResult(
    await supabase.rpc("set_my_leaderboard_settings", { p_visible: visible }),
  );
}
