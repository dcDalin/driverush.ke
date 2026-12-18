/**
 * The Supabase client for a request, for React Router loaders and actions.
 * It reads the session from the request's cookies and collects any cookies
 * Supabase refreshes into `headers`, which the loader must return:
 *
 *   const { supabase, headers } = createSupabaseServerClient(request);
 *   ...
 *   return data(result, { headers });
 *
 * It acts as the signed-in learner, so row level security applies. For
 * trusted server work that must bypass it, see `service.server.ts`.
 */
import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
} from "@supabase/ssr";
import { moveSessionCookies, sessionCookieOptions } from "@workspace/session";

import { getServerEnv } from "~/lib/env/env.server";

import { getSupabaseServerEnv } from "../env.server";
import type { Database } from "../types";

export function createSupabaseServerClient(request: Request) {
  const env = getSupabaseServerEnv();
  // One value per name: while the session cookies move to `.driverush.ke`
  // a browser can send a name twice, and the last is the newer
  // (`lib/server/session-cookies.server.ts`).
  const { cookies } = moveSessionCookies(
    parseCookieHeader(request.headers.get("Cookie") ?? "").map(
      ({ name, value }) => ({ name, value: value ?? "" }),
    ),
    getServerEnv().APP_ENV,
  );
  const headers = new Headers();

  const supabase = createServerClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    {
      // HTTPS only in production, never sent on another site's POST, and
      // in production set for `.driverush.ke`, so live.driverush.ke shares
      // the sign-in (`@workspace/session`).
      cookieOptions: sessionCookieOptions(getServerEnv().APP_ENV),
      cookies: {
        getAll() {
          return cookies;
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            headers.append(
              "Set-Cookie",
              serializeCookieHeader(name, value, options),
            );
          }
        },
      },
    },
  );

  return { supabase, headers };
}
