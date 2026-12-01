/**
 * The token in a notification email's "Stop these emails" link (owner,
 * 2026-11-30): which person and which kind, signed with HMAC-SHA256
 * (EMAIL_TOKEN_SECRET, shared by the Edge Function that writes the link and
 * the app that reads it). Good for a year, so an old email still works; no
 * one can make one for someone else without the secret.
 *
 * Plain Web Crypto: the same code in Node (the app) and Deno (the Edge
 * Functions).
 */
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export type StopClaim = { user: string; kind: string; at: number };

const encoder = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function hmac(data: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(data)),
  );
}

/** Equal bytes, in a time that does not depend on where they differ. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export async function signStopToken(
  claim: Omit<StopClaim, "at">,
  secret: string,
  now = Date.now(),
): Promise<string> {
  const payload = b64url(
    encoder.encode(
      JSON.stringify({ user: claim.user, kind: claim.kind, at: now }),
    ),
  );
  return `${payload}.${b64url(await hmac(payload, secret))}`;
}

/** The claim in a token, or null when it is forged, broken or too old. */
export async function readStopToken(
  token: string,
  secret: string,
  now = Date.now(),
): Promise<StopClaim | null> {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined || token.length > 600)
    return null;
  const given = fromB64url(signature);
  if (!given || !sameBytes(given, await hmac(payload, secret))) return null;
  const bytes = fromB64url(payload);
  if (!bytes) return null;
  try {
    const claim = JSON.parse(new TextDecoder().decode(bytes)) as StopClaim;
    if (
      typeof claim.user !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(claim.user) ||
      typeof claim.kind !== "string" ||
      !/^[a-z_]{3,48}$/.test(claim.kind) ||
      typeof claim.at !== "number" ||
      now - claim.at > YEAR_MS ||
      claim.at - now > 60_000
    )
      return null;
    return claim;
  } catch {
    return null;
  }
}
