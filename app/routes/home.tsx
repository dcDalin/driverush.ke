/**
 * DriveRush home. With theory on (`VITE_THEORY`), see `HomeWithTheory`
 * below. Otherwise one thing to do: the Model Town Board, which is what most
 * learners are after, as a picture and one button that starts the course or
 * carries on with it. One other choice under it: the road signs, as two short
 * rows. Then a quiet row naming the driving schools whose colours the board's
 * cars wear. Nothing else. The guides are a tab away, and in the footer.
 */
import { useCourseStart } from "~/components/board/use-course-start";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { HomeCourses } from "~/components/home/home-courses";
import { HomeHero } from "~/components/home/home-hero";
import { HomeSchools } from "~/components/home/home-schools";
import { HomeSigns } from "~/components/home/home-signs";
import { HomeTheory } from "~/components/home/home-theory";
import { HomeTheoryStart } from "~/components/home/home-theory-start";
import { useSession } from "~/lib/auth/session";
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

import type { Route } from "./+types/home";

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: "Model Town Board practice and Kenya road signs",
      description: `Practise the Model Town Board online, from lanes and the roundabout to routes and parking, and memorise ${SIGN_COUNT} Kenyan road signs for your NTSA test. Free.`,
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
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        {theoryOn() ? (
          <HomeWithTheory />
        ) : (
          <>
            <HomeHero />
            <HomeSigns />
          </>
        )}
        <HomeSchools />
      </main>
      <SiteFooter />
    </>
  );
}

/**
 * Home with theory on (owner, 2026-12-01). A first visit: the three
 * courses, equal, each with its Start. A learner who has started: theory
 * first if they have begun it (the path and Continue), then the board's
 * card and the signs; a learner who has only played the board keeps it
 * first, with theory offered under it.
 */
function HomeWithTheory() {
  const theory = useTheoryProgress();
  const board = useCourseStart();
  const session = useSession();
  const started =
    theory.ready &&
    board.ready &&
    (theory.started || board.done > 0 || session.status === "signed-in");
  if (!started) return <HomeCourses />;
  return (
    <>
      {theory.started ? <HomeTheory /> : null}
      <HomeHero greeting={!theory.started} />
      {theory.started ? null : <HomeTheoryStart />}
      <HomeSigns />
    </>
  );
}
