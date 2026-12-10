/**
 * The promotions shown now, on the server: `active_promos()` read with the
 * publishable key (the same answer for everyone, so no session), kept in
 * memory for a few minutes, and turned into the app's `Promo` shape with
 * full media URLs. The root loader hands the list to every page; a cold,
 * failed or slow read (over 8 seconds, 3 while the build prerenders:
 * `~/lib/build-read.server`) gives an empty list (no promotion), never an
 * error page, and says so (`ok`). As `~/lib/board/school-catalog.server.ts`.
 */
import { createClient } from "@supabase/supabase-js";

import { getSupabaseServerEnv } from "~/database/env.server";
import { getActivePromos } from "~/database/promos/queries";
import type { Database } from "~/database/types";
import { prerendering, readTimeoutMs } from "~/lib/build-read.server";

import { type Promo, toPromo } from "./types";

/** How long one read serves every request (the CDN keeps /api/promos as long). */
export const PROMOS_TTL_MS = 5 * 60_000;
/** The longest one read may take before the page goes on without promotions. */
export const PROMOS_READ_TIMEOUT_MS = 8_000;

const EMPTY: readonly Promo[] = [];

type Read = { list: readonly Promo[]; ok: boolean };

let cached: ({ at: number } & Read) | null = null;
let pending: Promise<Read> | null = null;

async function read(): Promise<readonly Promo[]> {
  const env = getSupabaseServerEnv();
  const client = createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            signal: AbortSignal.timeout(readTimeoutMs(PROMOS_READ_TIMEOUT_MS)),
          }),
      },
    },
  );
  const rows = await getActivePromos(client);
  return rows.map((row) => toPromo(row, env.SUPABASE_URL));
}

async function load(now: number): Promise<Read> {
  if (cached && now - cached.at < PROMOS_TTL_MS) return cached;
  pending ??= read()
    .then((list) => {
      cached = { at: Date.now(), list, ok: true };
      return cached;
    })
    .catch((error: unknown) => {
      console.error("active_promos could not be read", error);
      // At build, the rest of the pages take the fallback without waiting.
      if (!cached && prerendering()) {
        cached = { at: Date.now(), list: EMPTY, ok: false };
      }
      // Keep serving the last good list; with none, no promotions.
      return cached ?? { list: EMPTY, ok: false };
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** The promotions shown now, from memory if read in the last few minutes. */
export async function loadActivePromos(
  now = Date.now(),
): Promise<readonly Promo[]> {
  return (await load(now)).list;
}

/** The promotions, and whether they are real (`ok`) or the empty fallback. */
export async function readActivePromos(now = Date.now()): Promise<Read> {
  const { list, ok } = await load(now);
  return { list, ok };
}

/** For tests, and after a console change: forget the cached list. */
export function forgetActivePromos() {
  cached = null;
  pending = null;
}
