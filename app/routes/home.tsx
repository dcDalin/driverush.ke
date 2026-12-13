/**
 * DriveRush's public landing page (`/`, owner 2026-12-04: accounts are
 * required, so `/` is for people who have not signed up yet). The Model
 * Town Board leads, then the road signs, then theory (owner, 2026-12-03);
 * every Start makes the account first (`HomeLanding`). Then a quiet row
 * naming the driving schools whose colours the board's cars wear. One
 * prerendered file for everyone: a signed-in visitor is sent to their own
 * home (`/home`, `app-home.tsx`) by a head script before it paints.
 */
import { HomeLanding } from "~/components/home/home-landing";
import { HomeSchools } from "~/components/home/home-schools";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { HOME_PAGE } from "~/lib/page-titles";
import {
  BOARD_KEYWORDS,
  organizationLd,
  pageMeta,
  ROAD_SIGN_KEYWORDS,
  websiteLd,
} from "~/lib/site";

import type { Route } from "./+types/home";

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      // With theory on the page leads with the course, and says so. The
      // board and the signs stay in the title: they are what is searched.
      // The board first, as on the page (owner, 2026-12-03).
      ...HOME_PAGE,
      path: "/",
      extraKeywords: [...BOARD_KEYWORDS, ...ROAD_SIGN_KEYWORDS],
      ogImage: ogCardPath("board"),
      ogImageAlt: ogCardAlt("board"),
    }),
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@graph": [stripContext(organizationLd()), stripContext(websiteLd())],
      },
    },
  ];
}

function stripContext<T extends { "@context"?: unknown }>(
  obj: T,
): Omit<T, "@context"> {
  const { "@context": _ctx, ...rest } = obj;
  return rest;
}

export default function Home() {
  return (
    <main className="min-h-screen text-ink">
      <HomeLanding />
      <HomeSchools />
    </main>
  );
}
