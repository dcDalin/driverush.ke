/**
 * The browser's Supabase settings: the project URL and the publishable key,
 * from the page's settings (`window.ENV`, `app/lib/env/client.ts`). Both are
 * public by design; row level security is what protects the data.
 */
import { clientEnv } from "~/lib/env/client";

export type SupabaseClientEnv = {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
};

export function getSupabaseClientEnv(): SupabaseClientEnv {
  const env = clientEnv();
  return {
    SUPABASE_URL: env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY,
  };
}
