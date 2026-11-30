/**
 * Whether the learner said no to an invite (`school_invite_declines`). Only
 * the server asks, with the service role: a school can never read it (owner,
 * 2026-11-30), so to the school a declined invite looks unanswered, and
 * sending it again sends no email.
 */
import { orThrow } from "../result";
import { getSupabaseServiceClient } from "../supabase/service.server";

export async function inviteDeclined(linkId: string): Promise<boolean> {
  const row = orThrow(
    await getSupabaseServiceClient()
      .from("school_invite_declines")
      .select("link_id")
      .eq("link_id", linkId)
      .maybeSingle(),
  );
  return row !== null;
}
