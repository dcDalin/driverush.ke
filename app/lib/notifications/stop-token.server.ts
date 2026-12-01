/**
 * Reading a "Stop these emails" link (owner, 2026-11-30). The Edge Function
 * that sends notification emails signs each link with EMAIL_TOKEN_SECRET;
 * the app checks it with the same secret (`~shared/email-token.ts`).
 *
 * Locally the secret is the one in `supabase/config.toml`
 * (`[edge_runtime.secrets]`), used only when the database is on this
 * computer, so a hosted build without the setting reads no link at all.
 */
import { readStopToken, type StopClaim } from "~shared/email-token.ts";

import { KINDS } from "./kinds";

const LOCAL_SECRET = "local-email-token-secret-not-for-production-use";

function isLocalDatabase(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost";
  } catch {
    return false;
  }
}

export function emailTokenSecret(
  source: Record<string, string | undefined> = process.env,
): string | null {
  const set = source.EMAIL_TOKEN_SECRET?.trim();
  if (set && set.length >= 32) return set;
  return isLocalDatabase(source.SUPABASE_URL) ? LOCAL_SECRET : null;
}

/** Who and which kind, when the link is ours, unchanged and under a year old. */
export async function readStopLink(
  token: string | null,
  source?: Record<string, string | undefined>,
): Promise<StopClaim | null> {
  const secret = emailTokenSecret(source);
  if (!token || !secret || token.length > 2048) return null;
  const claim = await readStopToken(token, secret);
  if (!claim || !KINDS.some((k) => k.key === claim.kind)) return null;
  return claim;
}
