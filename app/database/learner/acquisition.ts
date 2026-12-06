/**
 * How the signed-in learner first came (owner, 2026-12-06), saved once from
 * the `dr_src` cookie when they finish /welcome. Writes return a `Result`.
 */
import type { FirstTouch } from "~/lib/acquisition";

import { type Result, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

export async function recordAcquisition(
  supabase: TypedSupabaseClient,
  touch: FirstTouch,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("record_acquisition", {
      p_source: touch.s ?? "",
      p_medium: touch.m,
      p_campaign: touch.c,
      p_content: touch.t,
      p_click_id: touch.k,
      p_landing_path: touch.p,
      p_first_seen_at: new Date(touch.at).toISOString(),
    }),
  ) as Result<null>;
}
