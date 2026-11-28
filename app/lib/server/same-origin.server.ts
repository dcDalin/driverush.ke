/**
 * Cross-site request forgery: a change (any POST, PUT, PATCH or DELETE) is
 * done only for this site's own pages. Browsers say where a request came
 * from (`Origin`, and `Sec-Fetch-Site` on every modern one); a request from
 * another site is turned away with a 403 before any action runs. A request
 * that says neither did not come from a browser page, so it carries no
 * victim's cookies by accident. Paystack's webhook comes from Paystack: its
 * signature is its gate (the pen test, 2026-11-28).
 */
import type { MiddlewareFunction } from "react-router";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
const SIGNED_ELSEWHERE = ["/api/webhooks/"];

export const sameOriginPosts: MiddlewareFunction<Response> = async (
  { request },
  next,
) => {
  if (SAFE.has(request.method)) return next();
  const url = new URL(request.url);
  if (SIGNED_ELSEWHERE.some((path) => url.pathname.startsWith(path))) {
    return next();
  }
  const origin = request.headers.get("Origin");
  const site = request.headers.get("Sec-Fetch-Site");
  const foreign =
    (origin !== null && origin !== url.origin && origin !== "null") ||
    origin === "null" ||
    site === "cross-site" ||
    site === "same-site";
  if (foreign) {
    return new Response("This change must come from DriveRush itself.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return next();
};
