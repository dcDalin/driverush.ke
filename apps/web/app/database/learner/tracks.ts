/**
 * The learner's progress tracks (owner, 2026-11-30): their own, and one per
 * school they paid for. Each has its own board progress and pass; the
 * learner chooses which one the app loads.
 */
import { orThrow, toResult } from "../result";
import type { Track, TypedSupabaseClient } from "../types";

export async function listMyTracks(
  supabase: TypedSupabaseClient,
): Promise<Track[]> {
  return orThrow(await supabase.rpc("my_tracks")) as Track[];
}

/** Loads this track from now on (an ended one opens read-only). */
export async function chooseTrack(
  supabase: TypedSupabaseClient,
  trackId: string,
) {
  return toResult(await supabase.rpc("choose_track", { p_track_id: trackId }));
}
