/**
 * Today's prices of DriveRush's own passes for public pages (owner,
 * 2026-12-06): the su's live offer (the launch's KES 10 month) or the list
 * price. Pages are prerendered, so the offer banner and the ad landing page
 * read these through `/api/pass-offer` in the browser; one read serves every
 * request for a minute, and a slow database (over 5 seconds, 3 while the
 * build prerenders: `~/lib/build-read.server`) answers "no offer" rather
 * than holding the page; the browser asks again either way.
 */
import { createClient } from "@supabase/supabase-js";

import { listPassPrices, type OwnPassPrice } from "~/database/billing/checkout";
import { getSupabaseServerEnv } from "~/database/env.server";
import type { Database } from "~/database/types";
import { prerendering, readTimeoutMs } from "~/lib/build-read.server";

const TTL_MS = 60_000;
const TIMEOUT_MS = 5_000;

let cached: { at: number; prices: OwnPassPrice[] } | null = null;

export async function loadPassPrices(): Promise<OwnPassPrice[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.prices;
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
            signal: AbortSignal.timeout(readTimeoutMs(TIMEOUT_MS)),
          }),
      },
    },
  );
  try {
    const prices = await listPassPrices(client);
    cached = { at: Date.now(), prices };
    return prices;
  } catch {
    // At build, the rest of the pages take "no offer" without waiting.
    if (!cached && prerendering()) cached = { at: Date.now(), prices: [] };
    return cached?.prices ?? [];
  }
}
