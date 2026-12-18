/**
 * The invite's two cookies (owner, 2026-12-03): `/i/:code` sets them on its
 * way home, `/api/me/referral` reads the code once the friend has an
 * account and clears both when the answer is final.
 *
 * - `dr_ref`: the code, httpOnly (no script reads or changes it), 30 days.
 * - `dr_ref_pending`: "1" and nothing else, readable, so the browser knows
 *   to ask once after sign-in (`ReferralClaim`) and never otherwise.
 */
import {
  normaliseInviteCode,
  REF_COOKIE,
  REF_COOKIE_DAYS,
  REF_PENDING_COOKIE,
} from "./code";

function attributes(maxAge: number, httpOnly: boolean, secure: boolean) {
  return [
    "Path=/",
    `Max-Age=${maxAge}`,
    "SameSite=Lax",
    httpOnly ? "HttpOnly" : null,
    secure ? "Secure" : null,
  ]
    .filter(Boolean)
    .join("; ");
}

/** Secure everywhere but a developer's own machine (plain http). */
export function secureCookies(
  request: Request,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.NODE_ENV === "production" || new URL(request.url).protocol === "https:"
  );
}

export function setRefCookies(code: string, secure: boolean): string[] {
  const age = REF_COOKIE_DAYS * 86_400;
  return [
    `${REF_COOKIE}=${code}; ${attributes(age, true, secure)}`,
    `${REF_PENDING_COOKIE}=1; ${attributes(age, false, secure)}`,
  ];
}

export function clearRefCookies(secure: boolean): string[] {
  return [
    `${REF_COOKIE}=; ${attributes(0, true, secure)}`,
    `${REF_PENDING_COOKIE}=; ${attributes(0, false, secure)}`,
  ];
}

/** The code the request's `dr_ref` cookie carries, if it is one. */
export function readRefCode(request: Request): string | null {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at < 0) continue;
    if (part.slice(0, at).trim() !== REF_COOKIE) continue;
    try {
      return normaliseInviteCode(decodeURIComponent(part.slice(at + 1).trim()));
    } catch {
      return null;
    }
  }
  return null;
}
