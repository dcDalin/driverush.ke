/**
 * The live app's Supabase client, one per page: the same project and the
 * same session cookies as driverush.ke (`@workspace/session`), so whoever
 * signed in there is signed in here. Every Supabase call of the live app is
 * a function in `app/database/`, as in the main app.
 */
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sessionCookieOptions } from "@workspace/session";

import type { ClientEnv } from "~/lib/env";

export type LiveSupabase = SupabaseClient;

let cached: LiveSupabase | null = null;

export function getSupabase(env: ClientEnv): LiveSupabase {
  cached ??= createBrowserClient(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: sessionCookieOptions(env.APP_ENV),
    },
  );
  return cached;
}
