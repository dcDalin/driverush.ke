/**
 * Reading a "Stop these emails" link (owner, 2026-11-30). The Edge Function
 * that sends notification emails signs each link with EMAIL_TOKEN_SECRET;
 * the app checks it with the same secret (`~shared/email-token.ts`).
 *
 * The secret is required everywhere (`app/lib/env/schema.ts`); locally it
 * is the one in `supabase/config.toml` (`[edge_runtime.secrets]`).
 */
import { readStopToken, type StopClaim } from "~shared/email-token.ts";

import { getServerEnv } from "~/lib/env/env.server";

import { KINDS } from "./kinds";

export function emailTokenSecret(): string {
  return getServerEnv().EMAIL_TOKEN_SECRET;
}

/** Who and which kind, when the link is ours, unchanged and under a year old. */
export async function readStopLink(
  token: string | null,
): Promise<StopClaim | null> {
  const secret = emailTokenSecret();
  if (!token || token.length > 2048) return null;
  const claim = await readStopToken(token, secret);
  if (!claim || !KINDS.some((k) => k.key === claim.kind)) return null;
  return claim;
}
