/**
 * Headers every response carries (root middleware; `netlify.toml` gives the
 * prerendered files the same, and a test keeps the two equal):
 *
 *   - no framing anywhere (clickjacking on the dashboards' one-tap actions);
 *   - no MIME sniffing; the address leaves only as the origin;
 *   - HTTPS only for a year; no camera, microphone or payment APIs;
 *   - a Content Security Policy, sent as Report-Only while it is checked
 *     against GA, PostHog, Supabase, the ads' pixels (Meta, TikTok, after
 *     the visitor allows them) and the inline head scripts. Switch the
 *     header name to enforce it once the browser console stays clean.
 *     Production's names no local address; anywhere else the browser talks
 *     to the local Supabase stack, so its origin (`SUPABASE_URL`, http and
 *     ws) is added there (`cspFor`);
 *   - anywhere that is not production (a local run, a production build
 *     tested locally), `X-Robots-Tag: noindex`, so search engines never
 *     list it.
 */
import type { MiddlewareFunction } from "react-router";

import { getServerEnv } from "~/lib/env/env.server";
import type { AppEnv } from "~/lib/env/schema";

const CSP_HEADER = "Content-Security-Policy-Report-Only";

/** The policy, with `connect` added to whom the page may talk. */
const csp = (connect: readonly string[] = []) =>
  [
    "default-src 'self'",
    // 'wasm-unsafe-eval': the 3D scenes' model decoder (meshopt) is
    // WebAssembly; it allows compiling WebAssembly only, not eval of strings.
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://www.googletagmanager.com https://*.posthog.com https://connect.facebook.net https://analytics.tiktok.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    // blob: and data: the 3D model loader reads a model's own pictures that way.
    [
      "connect-src 'self' blob: data: https://*.supabase.co wss://*.supabase.co https://*.posthog.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net https://analytics.tiktok.com https://*.tiktokw.us",
      ...connect,
    ].join(" "),
    "worker-src 'self' blob:",
    "frame-src https://www.youtube-nocookie.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.paystack.com https://accounts.google.com",
  ].join("; ");

/**
 * The policy a response carries: production's as it is; anywhere else it
 * may also talk to the Supabase it runs on, at its http and ws origin.
 */
export function cspFor(appEnv: AppEnv, supabaseUrl: string): string {
  if (appEnv === "production") return csp();
  const { origin, protocol } = new URL(supabaseUrl);
  if (protocol === "https:") return csp();
  return csp([origin, origin.replace(/^http/, "ws")]);
}

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy":
    "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  [CSP_HEADER]: csp(),
};

/** Everywhere but production (a local run): kept out of search. */
export function notForSearch(appEnv: AppEnv = getServerEnv().APP_ENV): boolean {
  return appEnv !== "production";
}

export const securityHeaders: MiddlewareFunction<Response> = async (
  _args,
  next,
) => {
  const response = await next();
  const local = notForSearch();
  const env = local ? getServerEnv() : null;
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (response.headers.has(key)) continue;
    response.headers.set(
      key,
      key === CSP_HEADER && env ? cspFor(env.APP_ENV, env.SUPABASE_URL) : value,
    );
  }
  if (local) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
};
