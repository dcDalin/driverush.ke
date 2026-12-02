/**
 * DriveRush home. With theory on (`VITE_THEORY`), see `HomeWithTheory`
 * below: a landing page for a first visit, a Continue page after.
 * Otherwise one thing to do: the Model Town Board, as a picture and one
 * button that starts the course or carries on with it. One other choice
 * under it: the road signs, as two short rows. Then a quiet row naming the
 * driving schools whose colours the board's cars wear. The guides are a
 * tab away, and in the footer.
 */
import { useCourseStart } from "~/components/board/use-course-start";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { HomeHero } from "~/components/home/home-hero";
import { HomeLanding } from "~/components/home/home-landing";
import { HomeSchools } from "~/components/home/home-schools";
import { HomeSigns } from "~/components/home/home-signs";
import { HomeTheory } from "~/components/home/home-theory";
import { HomeYourCourses } from "~/components/home/home-your-courses";
import { useSession } from "~/lib/auth/session";
import { passesOn } from "~/lib/board/use-paywall";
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
      // With theory on the page leads with the course, and says so. The
      // board and the signs stay in the title: they are what is searched.
      title: theoryOn()
        ? "Learn to drive in Kenya: theory, Model Town Board, road signs"
        : "Model Town Board practice and Kenya road signs",
      description: theoryOn()
        ? `Pass your NTSA driving test by doing: short driving theory lessons you play, the Model Town Board online, and ${SIGN_COUNT} Kenyan road signs. ${passesOn() ? "Free to start" : "Free"}, no account needed.`
        : `Practise the Model Town Board online, from lanes and the roundabout to routes and parking, and memorise ${SIGN_COUNT} Kenyan road signs for your NTSA test. Free.`,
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
        <HomeSchools wide={theoryOn()} />
      </main>
      <SiteFooter />
    </>
  );
}

/**
 * Home with theory on.
 *
 * A first visit is a landing page with one thing to do: the first question
 * of lesson 1, playable where you land, and one button on from it
 * (`HomeLanding`).
 *
 * A learner who has started gets their own page, again with one thing to
 * do: Continue, in the course they are in the middle of. Theory if they
 * have begun it (its chapter, `HomeTheory`), otherwise the board's card
 * (`HomeHero`). A learner in both keeps the board's card under the chapter,
 * with its day's drive and test date. Every other course is a tile under
 * that (`HomeYourCourses`), saying how far they are.
 */
function HomeWithTheory() {
  const theory = useTheoryProgress();
  const board = useCourseStart();
  const session = useSession();
  const started =
    theory.ready &&
    board.ready &&
    (theory.started || board.done > 0 || session.status === "signed-in");
  if (!started) return <HomeLanding />;
  if (!theory.started) {
    return (
      <>
        <HomeHero />
        <HomeYourCourses without={["board"]} />
      </>
    );
  }
  const onBoard = board.done > 0;
  return (
    <>
      <HomeTheory />
      {onBoard ? <HomeHero greeting={false} lessonsDone={theory.done} /> : null}
      <HomeYourCourses
        without={onBoard ? ["theory", "board"] : ["theory"]}
        account={!onBoard}
      />
    </>
  );
}
