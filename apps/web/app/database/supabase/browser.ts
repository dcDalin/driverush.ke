/**
 * The browser's Supabase client, one per page. It keeps the session in
 * cookies (not localStorage) so server loaders see the same session.
 */
import { createBrowserClient } from "@supabase/ssr";
import { sessionCookieOptions } from "@workspace/session";

import { clientEnv } from "~/lib/env/client";

import { getSupabaseClientEnv } from "../env.client";
import type { Database } from "../types";

let cached: ReturnType<typeof createBrowserClient<Database>> | null = null;

export function getSupabaseBrowserClient() {
  if (!cached) {
    const env = getSupabaseClientEnv();
    cached = createBrowserClient<Database>(
      env.SUPABASE_URL,
      env.SUPABASE_PUBLISHABLE_KEY,
      // The same cookies as the server's: `.driverush.ke` in production.
      { cookieOptions: sessionCookieOptions(clientEnv().APP_ENV) },
    );
  }
  return cached;
}
