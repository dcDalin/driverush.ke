/**
 * The live app's settings in the browser (docs/live/operations.md, Settings
 * and secrets). The Worker writes them into the page as `window.ENV` when it
 * serves `index.html`, and answers the same at `/api/env`, which the app
 * asks only when the page came without them. The house rule holds: no
 * `VITE_` settings and no `import.meta.env`; what differs follows `APP_ENV`.
 */
import type { AppEnv } from "@workspace/session";
import { z } from "zod";

export const clientEnvSchema = z.object({
  APP_ENV: z.enum(["development", "test", "production"]),
  MAIN_ORIGIN: z.url(),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export type ClientEnv = z.infer<typeof clientEnvSchema> & { APP_ENV: AppEnv };

declare global {
  // The page's settings, written by the Worker before any module runs.
  var ENV: unknown;
}

let cached: ClientEnv | null = null;

/** The settings, from the page or else the Worker; refuses bad ones. */
export async function loadClientEnv(
  fetcher: typeof fetch = fetch,
  fromPage: unknown = globalThis.ENV,
): Promise<ClientEnv> {
  if (cached) return cached;
  const raw =
    fromPage ??
    (await fetcher("/api/env", { headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null));
  const parsed = clientEnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("The live app's settings are missing or wrong.");
  }
  cached = parsed.data;
  return cached;
}

/** For tests: forget the settings read so far. */
export function forgetClientEnv() {
  cached = null;
}
