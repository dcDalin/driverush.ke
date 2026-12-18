/**
 * GET /api/promos: the promotions shown now (exclusive liveries and ads, as
 * URLs) for the browser to refresh its list without a page load
 * (`usePromosRefresh`). Public and the same for everyone, so Netlify's CDN
 * keeps it and serves a stale copy while it fetches the next.
 */
import { data } from "react-router";

import { loadActivePromos } from "~/lib/promos/catalog.server";

export async function loader() {
  const promos = await loadActivePromos();
  return data(
    { promos },
    {
      headers: {
        "Cache-Control":
          "public, max-age=60, s-maxage=300, stale-while-revalidate=86400",
      },
    },
  );
}
