/**
 * Headers every response carries (root middleware; `vercel.json` gives the
 * prerendered files the same, and a test keeps the two equal):
 *
 *   - no framing anywhere (clickjacking on the dashboards' one-tap actions);
 *   - no MIME sniffing; the address leaves only as the origin;
 *   - HTTPS only for a year; no camera, microphone or payment APIs;
 *   - a Content Security Policy, sent as Report-Only while it is checked
 *     against GA, PostHog, Supabase, the ads' pixels (Meta, TikTok, after
 *     the visitor allows them) and the inline head scripts. Switch the
 *     header name to enforce it once the browser console stays clean;
 *   - on any Vercel deploy that is not production (staging.driverush.ke,
 *     previews), `X-Robots-Tag: noindex`, so search engines never list it.
 *     `vercel.json` says the same for staging's prerendered files.
 */
import type { MiddlewareFunction } from "react-router";

import { getServerEnv } from "~/lib/env/env.server";
import type { AppEnv } from "~/lib/env/schema";

const CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval': the 3D scenes' model decoder (meshopt) is
  // WebAssembly; it allows compiling WebAssembly only, not eval of strings.
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://www.googletagmanager.com https://*.posthog.com https://connect.facebook.net https://analytics.tiktok.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  // blob: and data: the 3D model loader reads a model's own pictures that way.
  "connect-src 'self' blob: data: https://*.supabase.co wss://*.supabase.co https://*.posthog.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net https://analytics.tiktok.com https://*.tiktokw.us http://127.0.0.1:54721 ws://127.0.0.1:54721",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.paystack.com https://accounts.google.com",
].join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy":
    "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Content-Security-Policy-Report-Only": CSP,
};

/** Every deploy but production (staging, a local run): kept out of search. */
export function notForSearch(appEnv: AppEnv = getServerEnv().APP_ENV): boolean {
  return appEnv !== "production";
}

export const securityHeaders: MiddlewareFunction<Response> = async (
  _args,
  next,
) => {
  const response = await next();
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(key)) response.headers.set(key, value);
  }
  if (notForSearch()) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
};
