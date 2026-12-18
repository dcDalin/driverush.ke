/**
 * How a learner first came (owner, 2026-12-06: the launch runs on Meta and
 * TikTok ads). The first visit whose address carries a campaign (utm_*) or
 * an ad's click id is kept on the phone in a 30-day cookie, `dr_src`, so the
 * account made days later still knows which ad it came from. The /welcome
 * action reads it and saves it once (`record_acquisition`). Only the tags
 * and which network's click id it was: never the click id itself.
 */
import * as React from "react";

export const ACQUISITION_COOKIE = "dr_src";
const MAX_AGE = 30 * 86_400;
const CLICK_IDS = ["fbclid", "ttclid", "gclid"] as const;

export type FirstTouch = {
  /** utm_source, utm_medium, utm_campaign, utm_content. */
  s?: string;
  m?: string;
  c?: string;
  t?: string;
  /** Which ad network's click id was on the address. */
  k?: (typeof CLICK_IDS)[number];
  /** The landing path. */
  p: string;
  /** When, epoch ms. */
  at: number;
};

const clip = (v: string | null, n: number) =>
  v ? v.trim().slice(0, n) || undefined : undefined;

/** The first touch an address carries, or null if it carries no campaign. */
export function firstTouchOf(url: URL, now = Date.now()): FirstTouch | null {
  const q = url.searchParams;
  const k = CLICK_IDS.find((id) => q.has(id));
  const s = clip(q.get("utm_source"), 80);
  if (!s && !k) return null;
  return {
    s,
    m: clip(q.get("utm_medium"), 80),
    c: clip(q.get("utm_campaign"), 120),
    t: clip(q.get("utm_content"), 120),
    k,
    p: url.pathname.slice(0, 200),
    at: now,
  };
}

/** Reads the cookie's value back (server or browser); null if missing or bad. */
export function parseFirstTouch(
  raw: string | null | undefined,
): FirstTouch | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as Partial<FirstTouch>;
    if (typeof v !== "object" || v === null || typeof v.p !== "string")
      return null;
    const str = (x: unknown, n: number) =>
      typeof x === "string" && x.trim() ? x.trim().slice(0, n) : undefined;
    const k = CLICK_IDS.find((id) => id === v.k);
    const s = str(v.s, 80);
    if (!s && !k) return null;
    return {
      s,
      m: str(v.m, 80),
      c: str(v.c, 120),
      t: str(v.t, 120),
      k,
      p: v.p.slice(0, 200),
      at: typeof v.at === "number" ? v.at : Date.now(),
    };
  } catch {
    return null;
  }
}

/** The cookie's value from a Cookie header. */
export function firstTouchFromCookies(
  header: string | null,
): FirstTouch | null {
  const hit = (header ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(`${ACQUISITION_COOKIE}=`));
  return hit ? parseFirstTouch(hit.slice(ACQUISITION_COOKIE.length + 1)) : null;
}

/** A Set-Cookie that clears it (once saved on the account). */
export const CLEAR_ACQUISITION_COOKIE = `${ACQUISITION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;

/**
 * Keeps the first tagged visit on this phone (the root calls it on every
 * page): a later tagged visit never replaces it, so the ad that brought them
 * first gets the credit.
 */
export function useFirstTouch() {
  React.useEffect(() => {
    try {
      if (document.cookie.includes(`${ACQUISITION_COOKIE}=`)) return;
      const touch = firstTouchOf(new URL(window.location.href));
      if (!touch) return;
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${ACQUISITION_COOKIE}=${encodeURIComponent(JSON.stringify(touch))}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
    } catch {
      // Measuring never breaks a page.
    }
  }, []);
}
