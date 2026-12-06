/**
 * Meta's and TikTok's pixels, for the launch's ads (owner, 2026-12-06), with
 * no library: the snippets are ours, so what loads and when is in this file.
 *
 *  - Nothing loads until the visitor taps Allow on the consent bar
 *    (`components/consent/ad-consent-bar.tsx`); the choice is kept on the
 *    device (`dr:ad-consent`). No thanks means nothing loads, ever, on it.
 *  - Never in test (CI, the end-to-end servers), never on `/tools`,
 *    `/school` or `/console`, and never for a browser the server called a
 *    bot or a data centre (GA's own answer, `dr:measure`, kept for the tab).
 *  - Events: PageView on every page (`usePixelPageviews`), and the three that
 *    matter for the ads: CompleteRegistration (onboarding done),
 *    InitiateCheckout (a pass's Pay button) and Purchase (a settled pass, its
 *    payment reference as the event id, ready for a server-side Conversions
 *    API later). With the KES 10k budget the ads optimise on sign-up.
 *
 * The ids are each network's pixel (`META_PIXEL_ID`, `TIKTOK_PIXEL_ID`,
 * from `window.ENV`).
 */
import * as React from "react";
import { useLocation } from "react-router";

import { clientEnv } from "~/lib/env/client";

export const AD_CONSENT_KEY = "dr:ad-consent";
const MEASURE_KEY = "dr:measure";
const NEVER = /^\/(tools|school|console)(\/|$)/;

export type AdConsent = "yes" | "no";

type Fbq = ((...args: unknown[]) => void) & { loaded?: boolean };
type Ttq = {
  page: () => void;
  track: (e: string, p?: object, o?: object) => void;
};
type PixelWindow = Window & { fbq?: Fbq; ttq?: Ttq };

export function readAdConsent(): AdConsent | null {
  try {
    const v = localStorage.getItem(AD_CONSENT_KEY);
    return v === "yes" || v === "no" ? v : null;
  } catch {
    return null;
  }
}

/** Whether this page may ever carry the pixels (environment, path). */
export function pixelsAllowedHere(pathname: string, appEnv: string): boolean {
  return appEnv !== "test" && !NEVER.test(pathname);
}

function measured(): boolean {
  try {
    // The server's "is this a person?" answer, asked by GA's head script.
    return sessionStorage.getItem(MEASURE_KEY) !== "0";
  } catch {
    return true;
  }
}

let loaded = false;

/** Loads both pixels once (after consent), and sends the first PageView. */
export function loadPixels(): void {
  if (loaded || typeof window === "undefined") return;
  const env = clientEnv();
  if (!pixelsAllowedHere(window.location.pathname, env.APP_ENV)) return;
  if (readAdConsent() !== "yes" || !measured()) return;
  loaded = true;
  try {
    const w = window as PixelWindow;
    // Meta's base code, as Meta publishes it, without the inline <noscript>.
    /* eslint-disable */
    (function (f: any, b: Document, e: string, v: string) {
      if (f.fbq) return;
      const n: any = (f.fbq = function (...args: unknown[]) {
        n.callMethod ? n.callMethod(...args) : n.queue.push(args);
      });
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = "2.0";
      n.queue = [];
      const t = b.createElement(e) as HTMLScriptElement;
      t.async = true;
      t.src = v;
      b.head.appendChild(t);
    })(w, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    /* eslint-enable */
    w.fbq?.("init", env.META_PIXEL_ID);
    w.fbq?.("track", "PageView");

    // TikTok's base code, likewise.
    /* eslint-disable */
    (function (w: any, t: string) {
      w.TiktokAnalyticsObject = t;
      const ttq: any = (w[t] = w[t] || []);
      ttq.methods = [
        "page",
        "track",
        "identify",
        "instances",
        "debug",
        "on",
        "off",
        "once",
        "ready",
        "alias",
        "group",
        "enableCookie",
        "disableCookie",
      ];
      ttq.setAndDefer = function (o: any, m: string) {
        o[m] = function (...args: unknown[]) {
          o.push([m, ...args]);
        };
      };
      for (const m of ttq.methods) ttq.setAndDefer(ttq, m);
      ttq.load = function (id: string) {
        const s = document.createElement("script");
        s.async = true;
        s.src = `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${id}&lib=${t}`;
        document.head.appendChild(s);
      };
    })(w, "ttq");
    /* eslint-enable */
    (w as unknown as { ttq: { load: (id: string) => void } }).ttq.load(
      env.TIKTOK_PIXEL_ID,
    );
    w.ttq?.page();
  } catch {
    // Measuring never breaks a page.
  }
}

/** The events the ads optimise on, in each network's own names. */
const NAMES = {
  CompleteRegistration: {
    meta: "CompleteRegistration",
    tiktok: "CompleteRegistration",
  },
  InitiateCheckout: { meta: "InitiateCheckout", tiktok: "InitiateCheckout" },
  Purchase: { meta: "Purchase", tiktok: "CompletePayment" },
} as const;

export type AdEventName = keyof typeof NAMES;

/**
 * One conversion to both networks; nothing without consent or off the
 * pages that carry the pixels. `value` in shillings.
 */
export function adEvent(
  name: AdEventName,
  params: { value?: number; eventId?: string; contentName?: string } = {},
): void {
  if (!loaded) loadPixels();
  if (!loaded) return;
  try {
    const w = window as PixelWindow;
    const money =
      params.value !== undefined
        ? { value: params.value, currency: "KES" }
        : {};
    w.fbq?.(
      "track",
      NAMES[name].meta,
      { ...money, content_name: params.contentName },
      params.eventId ? { eventID: params.eventId } : undefined,
    );
    w.ttq?.track(
      NAMES[name].tiktok,
      { ...money, content_name: params.contentName },
      params.eventId ? { event_id: params.eventId } : undefined,
    );
  } catch {
    // Measuring never breaks a page.
  }
}

/** Loads the pixels if allowed, and sends a PageView on each later page. */
export function usePixelPageviews(): void {
  const { pathname } = useLocation();
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      loadPixels();
      return;
    }
    if (!loaded) return;
    if (!pixelsAllowedHere(pathname, clientEnv().APP_ENV)) return;
    try {
      const w = window as PixelWindow;
      w.fbq?.("track", "PageView");
      w.ttq?.page();
    } catch {
      // Measuring never breaks a page.
    }
  }, [pathname]);
}

/** Saves the visitor's choice; Allow loads the pixels at once. */
export function setAdConsent(choice: AdConsent): void {
  try {
    localStorage.setItem(AD_CONSENT_KEY, choice);
  } catch {
    // Private mode: asked again next visit.
  }
  if (choice === "yes") loadPixels();
}
