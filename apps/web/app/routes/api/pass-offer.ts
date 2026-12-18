/**
 * GET /api/pass-offer: today's prices of DriveRush's own passes, for the
 * offer banner and the ad landing page (owner, 2026-12-06). Public and the
 * same for everyone, so the CDN keeps it a couple of minutes: an offer the su
 * starts or stops shows within about that.
 */
import { data } from "react-router";

import { loadPassPrices } from "~/lib/pass/pass-prices.server";

export async function loader() {
  const prices = await loadPassPrices();
  return data(
    { prices },
    {
      headers: {
        "Cache-Control":
          "public, max-age=60, s-maxage=120, stale-while-revalidate=600",
      },
    },
  );
}
