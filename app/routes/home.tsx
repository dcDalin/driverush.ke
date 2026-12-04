/**
 * DriveRush home. The Model Town Board leads, because it is what learners
 * and driving schools value and pay for most; then the road signs, then
 * theory (owner, 2026-12-03). A first visit is a landing page with one
 * button into level 1 (`HomeLanding`); a learner who has begun gets their
 * own page, "What should we do today?" (`HomeToday`). Then a quiet row
 * naming the driving schools whose colours the board's cars wear.
 */
import * as React from "react";

import { useCourseStart } from "~/components/board/use-course-start";
import { HomeLanding } from "~/components/home/home-landing";
import { HomeSchools } from "~/components/home/home-schools";
import { HomeToday } from "~/components/home/home-today";
import { useSession } from "~/lib/auth/session";
import { freeLabel } from "~/lib/board/free-copy";
import { rootSchools } from "~/lib/board/poster";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { SIGN_COUNT } from "~/lib/road-signs";
import {
  BOARD_KEYWORDS,
  organizationLd,
  pageMeta,
  ROAD_SIGN_KEYWORDS,
  websiteLd,
} from "~/lib/site";
import { warmBoard, warmScenes } from "~/lib/three/warm";
import { useSignProgress } from "~/lib/use-sign-progress";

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
      description: `Practise the Model Town Board online, from lanes and the roundabout to routes and parking, then learn ${SIGN_COUNT} Kenyan road signs${theoryOn() ? " and the driving theory" : ""} for your NTSA test. ${freeLabel()}, no account needed.`,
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
      <HomePage />
      <HomeSchools />
    </main>
  );
}

/**
 * Which page a learner gets. The server and the first paint always draw
 * the first visit (`/` is built ahead of time, the same file for
 * everyone); it becomes the learner's own once their saved progress is
 * read on the phone and says they have begun something, or they are
 * signed in.
 */
function HomePage() {
  const board = useCourseStart();
  const theory = useTheoryProgress();
  const signs = useSignProgress();
  const session = useSession();
  const theoryReady = !theoryOn() || theory.ready;
  const signsBegun = Boolean(
    signs &&
    (Object.keys(signs.pelican ?? {}).length > 0 ||
      Object.keys(signs["3d"] ?? {}).length > 0),
  );
  const begun =
    board.ready &&
    theoryReady &&
    (board.done > 0 ||
      (theoryOn() && theory.started) ||
      signsBegun ||
      session.status === "signed-in");
  // The board leads, so its 3D (and the physics) is fetched once the page
  // is idle: Start then opens the table with no wait. A learner who has
  // begun theory gets the lesson scenes' 3D too. Never on data saver.
  React.useEffect(() => warmBoard(), []);
  const theoryStarted = theoryOn() && theory.started;
  React.useEffect(
    () => (theoryStarted ? warmScenes() : undefined),
    [theoryStarted],
  );
  return begun ? <HomeToday /> : <HomeLanding />;
}
