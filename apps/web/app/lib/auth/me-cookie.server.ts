/**
 * The sign-in wall's profile, kept for a few minutes (owner, 2026-12-05:
 * fast first loads). Every page behind the wall needs the person's profile
 * (onboarded or not, their name for the menu), and reading it was a second
 * Supabase call on every request, after the session check. Once read, it is
 * kept in a signed cookie, `dr_me`, for `ME_MINUTES`; a request within that
 * time skips `my_profile`.
 *
 *   - Only for an onboarded profile, so `/welcome` always reads fresh.
 *   - Bound to the session's user (`sub`): another account's cookie, or one
 *     edited by hand (the signature), is ignored and read again.
 *   - `forgetMe` clears it where the profile changes (onboarding, settings)
 *     and at sign-out.
 *   - The session itself is still checked on every request (`getClaims`),
 *     and the database checks every call: this only saves a read.
 *
 * Signed (HMAC-SHA256) with a key derived from `EMAIL_TOKEN_SECRET` for this
 * one purpose, so it needs no setting of its own. httpOnly, Secure in
 * production, SameSite=Lax. It holds what the Supabase session cookie
 * already holds about the person (their email) and their profile's names.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

import type { MyProfile } from "~/database/profiles/profile";
import { getServerEnv } from "~/lib/env/env.server";

export const ME_COOKIE = "dr_me";
/** How long a kept profile is used before it is read again. */
export const ME_MINUTES = 10;

type Kept = { sub: string; exp: number; p: MyProfile };

let key: Buffer | null = null;
function signingKey(secret = getServerEnv().EMAIL_TOKEN_SECRET): Buffer {
  if (!key) {
    key = createHmac("sha256", secret).update("driverush dr_me v1").digest();
  }
  return key;
}

function sign(body: string, k: Buffer): string {
  return createHmac("sha256", k).update(body).digest("base64url");
}

/** The cookie's value for this profile (exported for tests). */
export function meValue(
  profile: MyProfile,
  now = Date.now(),
  k = signingKey(),
): string {
  const kept: Kept = {
    sub: profile.id,
    exp: now + ME_MINUTES * 60_000,
    p: profile,
  };
  const body = Buffer.from(JSON.stringify(kept)).toString("base64url");
  return `${body}.${sign(body, k)}`;
}

/** The kept profile for `sub`, if the cookie is ours, theirs and in time. */
export function readMeValue(
  value: string | null | undefined,
  sub: string,
  now = Date.now(),
  k = signingKey(),
): MyProfile | null {
  if (!value || value.length > 4096) return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1), "base64url");
  const wanted = Buffer.from(sign(body, k), "base64url");
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return null;
  }
  try {
    const kept = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as Partial<Kept>;
    if (kept.sub !== sub || typeof kept.exp !== "number" || kept.exp <= now) {
      return null;
    }
    const p = kept.p;
    if (!p || p.id !== sub || !p.onboarded) return null;
    return p;
  } catch {
    return null;
  }
}

function cookieValue(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === ME_COOKIE) {
      return part.slice(at + 1).trim();
    }
  }
  return null;
}

const SECURE = process.env.NODE_ENV === "production" ? "; Secure" : "";

/** The kept profile on this request for `sub`, or null to read it. */
export function keptProfile(request: Request, sub: string): MyProfile | null {
  return readMeValue(cookieValue(request), sub);
}

/** Keeps an onboarded profile for the next few minutes (on `headers`). */
export function keepProfile(headers: Headers, profile: MyProfile) {
  if (!profile.onboarded) return;
  headers.append(
    "Set-Cookie",
    `${ME_COOKIE}=${meValue(profile)}; Path=/; Max-Age=${ME_MINUTES * 60}; HttpOnly; SameSite=Lax${SECURE}`,
  );
}

/** Forgets the kept profile: the next request reads it again. */
export function forgetMe(headers: Headers) {
  headers.append(
    "Set-Cookie",
    `${ME_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${SECURE}`,
  );
}
