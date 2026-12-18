/**
 * No answer about a person is ever kept by a shared cache (the pen test,
 * 2026-11-28). The root's `headers` marks pages public for the CDN, and a
 * fetcher's `.data` request to a resource route (`/api/me/places`, the
 * account menu) came back with that public header: the CDN could have
 * served one person's schools to the next for an hour, and the browser
 * served the owner's to the learner who signed in after them on the same
 * phone.
 *
 * So, after every route has answered, the answer is `private, no-store`
 * when:
 *   - the request carries a Supabase session cookie (anything rendered for a
 *     signed-in person), or
 *   - the answer sets a cookie (a refreshed session, a toast), or
 *   - it is under a path that is about one person, whoever asks.
 * Public pages for guests keep their CDN caching, and Netlify's shared
 * (durable) cache with it (`netlifyCdnCacheFor`). A private answer never
 * carries Netlify's own CDN header, whatever the route set.
 */
import type { MiddlewareFunction } from "react-router";

import {
  NETLIFY_CDN_CACHE,
  netlifyCdnCacheFor,
  PRIVATE_NO_STORE,
} from "~/lib/http-cache";

const PRIVATE_PATHS =
  /^\/(api\/(me|cron|flash|username-available)|pass|school|console|account|auth|home|learn|leaderboard|theory|welcome|sign-in|sign-up|sign-out|forgot-password|reset-password|model-town-board\/(levels|play|learn)|road-signs\/(pelican|3d))(\/|\.data|$)/;
const SESSION_COOKIE = /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=/;

export const privateAnswers: MiddlewareFunction<Response> = async (
  { request },
  next,
) => {
  const response = await next();
  const path = new URL(request.url).pathname;
  if (
    SESSION_COOKIE.test(request.headers.get("Cookie") ?? "") ||
    response.headers.has("Set-Cookie") ||
    PRIVATE_PATHS.test(path)
  ) {
    response.headers.set("Cache-Control", PRIVATE_NO_STORE);
  }
  const cdn = netlifyCdnCacheFor(response.headers.get("Cache-Control"));
  if (cdn) response.headers.set(NETLIFY_CDN_CACHE, cdn);
  else response.headers.delete(NETLIFY_CDN_CACHE);
  return response;
};
