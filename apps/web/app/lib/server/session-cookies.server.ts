/**
 * The session cookies' move to `.driverush.ke` (root middleware; owner's plan,
 * docs/live/operations.md, "The cookie change"), so live.driverush.ke reads
 * the same sign-in. New sessions are set for `.driverush.ke` already
 * (`sessionCookieOptions`, in both Supabase clients); a browser still holding
 * driverush.ke-only cookies gets them set again for `.driverush.ke` with the
 * same value, the old ones deleted, and a marker, on its next request
 * (`moveSessionCookies`), so nobody is signed out. Production only: locally
 * both sites are on localhost and share cookies already.
 *
 * Kept until 2027-02-18 (60 days after it shipped); then this file, its test
 * and its line in `root.tsx` go.
 */
import { parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { moveSessionCookies } from "@workspace/session";
import type { MiddlewareFunction } from "react-router";

import { getServerEnv } from "~/lib/env/env.server";
import type { AppEnv } from "~/lib/env/schema";

/** The names a response already sets (a refresh this request made wins). */
function namesSet(response: Response) {
  return new Set(
    response.headers
      .getSetCookie()
      .map((cookie) => cookie.slice(0, cookie.indexOf("=")).trim()),
  );
}

/** Adds the move's cookies to a response; answers it for the caller. */
export function addSessionMove(
  request: Request,
  response: Response,
  appEnv: AppEnv,
): Response {
  const cookies = parseCookieHeader(request.headers.get("Cookie") ?? "").map(
    ({ name, value }) => ({ name, value: value ?? "" }),
  );
  const { set } = moveSessionCookies(cookies, appEnv);
  if (set.length === 0) return response;
  const already = namesSet(response);
  for (const { name, value, options } of set) {
    // The deletes of the old cookies always go; a value the request's own
    // Supabase client set (a refreshed session) is newer than ours.
    if (value !== "" && already.has(name)) continue;
    response.headers.append(
      "Set-Cookie",
      serializeCookieHeader(name, value, options),
    );
  }
  return response;
}

export const sessionCookieMove: MiddlewareFunction<Response> = async (
  { request },
  next,
) => addSessionMove(request, await next(), getServerEnv().APP_ENV);
