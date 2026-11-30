/**
 * The nightly job's progress part (owner, 2026-11-30): summaries left stale
 * by a course change are refreshed, raw practice events past 180 days go
 * (their totals stay), and yesterday's platform numbers are kept
 * (`private.progress_nightly`). Safe to run twice.
 */
import { getSupabaseServiceClient } from "~/database/supabase/service.server";

export async function progressNightly() {
  const { data, error } =
    await getSupabaseServiceClient().rpc("progress_nightly");
  if (error) throw new Error(`progress_nightly: ${error.message}`);
  return data as { refreshed: number; pruned: number; day: string };
}
