/**
 * The server's Supabase settings, from the checked settings
 * (`app/lib/env/schema.ts`). The service role key bypasses row level
 * security, so it lives only on the server: never in the browser's
 * `window.ENV`, never in code that reaches it.
 */
import { getServerEnv } from "~/lib/env/env.server";

export type SupabaseServerEnv = {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
};

export function getSupabaseServerEnv(): SupabaseServerEnv {
  const env = getServerEnv();
  return {
    SUPABASE_URL: env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
  };
}
