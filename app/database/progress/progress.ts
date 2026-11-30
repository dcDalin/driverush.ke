/**
 * The signed-in learner's saved progress (`learner_progress`), one row per
 * app store and track, each `{ json: <the store's saved localStorage value> }`.
 * The board course is kept per track (one per pass); every other store on the
 * learner's own track. Row level security limits reads to the caller's own
 * rows and refuses writes to a track whose pass has ended.
 */
import { orThrow, type Result, toResult } from "../result";
import type { Json, ProgressStoreName, TypedSupabaseClient } from "../types";

export type ProgressRow = {
  store: ProgressStoreName;
  trackId: string;
  data: Json;
};

export async function listMyProgress(
  supabase: TypedSupabaseClient,
): Promise<ProgressRow[]> {
  const rows = orThrow(
    await supabase.from("learner_progress").select("store, track_id, data"),
  );
  return rows.map((row) => ({
    store: row.store as ProgressStoreName,
    trackId: row.track_id,
    data: row.data,
  }));
}

/** One track's saved board (or any store), or null. */
export async function getTrackProgress(
  supabase: TypedSupabaseClient,
  trackId: string,
  store: ProgressStoreName,
): Promise<Json | null> {
  const row = orThrow(
    await supabase
      .from("learner_progress")
      .select("data")
      .eq("track_id", trackId)
      .eq("store", store)
      .maybeSingle(),
  );
  return row?.data ?? null;
}

export type ProgressUpload = {
  store: ProgressStoreName;
  trackId: string;
  data: { json: Json };
  version: number;
};

export async function upsertMyProgress(
  supabase: TypedSupabaseClient,
  userId: string,
  rows: ProgressUpload[],
): Promise<Result<null>> {
  if (rows.length === 0) return { data: null, error: null };
  return toResult(
    await supabase.from("learner_progress").upsert(
      rows.map(({ trackId, ...row }) => ({
        user_id: userId,
        track_id: trackId,
        ...row,
      })),
      { onConflict: "track_id,store" },
    ),
  );
}
