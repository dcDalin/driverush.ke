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
import { freeLabel } from "~/lib/board/free-copy";
import { rootSchools } from "~/lib/board/poster";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { SIGN_COUNT } from "~/lib/road-signs";
import {
  BOARD_KEYWORDS,
  organizationLd,
  pageMeta,
  ROAD_SIGN_KEYWORDS,
  websiteLd,
} from "~/lib/site";

import type { Route } from "./+types/home";

export function meta({ matches }: Route.MetaArgs) {
  return [
    ...pageMeta({
      // With theory on the page leads with the course, and says so. The
      // board and the signs stay in the title: they are what is searched.
      // The board first, as on the page (owner, 2026-12-03).
      title: theoryOn()
        ? "Model Town Board practice, Kenya road signs and driving theory"
        : "Model Town Board practice and Kenya road signs",
      description: `Practise the Model Town Board online, from lanes and the roundabout to routes and parking, then learn ${SIGN_COUNT} Kenyan road signs${theoryOn() ? " and the driving theory" : ""} for your NTSA test. ${freeLabel()} with a free account.`,
      path: "/",
      extraKeywords: [...BOARD_KEYWORDS, ...ROAD_SIGN_KEYWORDS],
      ogImage: ogCardPath("board", rootSchools(matches)),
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
