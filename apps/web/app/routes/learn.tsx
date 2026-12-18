/**
 * `/learn`: the course map (owner, 2026-12-03), opened by where the learner
 * stands (owner, 2026-12-05): their pass at a glance (days left, amber from
 * 14 days, red from 7 and once ended, `PassStatusCard`) and how ready they
 * are for the NTSA test (`ReadinessOverview`: one number, the three parts,
 * the mock test and the test day, and the one thing to do next). Then
 * everything a learner can study, in the owner's order: the Model Town
 * Board's units and levels, the road sign trainers, then theory's chapters
 * and lessons. Each shows its stars and best, done or next, and (for a
 * learner without a pass) whether it is free or opens with a pass, the
 * same Pass chip as everywhere. Locked things are shown, never hidden.
 *
 * Behind the sign-in wall, but no loader: the learner's progress is read
 * from the phone once the page runs (the board store, the sign stores, the
 * theory store and the database's theory lessons), and the pass from
 * `useEntitlement()`; the first paint holds each card's place.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowRightIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { LevelPicker } from "~/components/board/level-picker";
import { WithSnapshot } from "~/components/data/with-snapshot";
import {
  BOARD_SECTION,
  LEARN_SECTION as SECTION,
  SectionHead,
} from "~/components/learn/learn-section";
import { LearnSigns } from "~/components/learn/learn-signs";
import { LearnSkeleton } from "~/components/learn/learn-skeleton";
import { PassStatusCard } from "~/components/learn/pass-status-card";
import { ReadinessOverview } from "~/components/learn/readiness-overview";
import { CourseTree } from "~/components/lesson/course-tree/course-tree";
import { ShowFreeContext } from "~/components/lesson/course-tree/use-stop";
import { BackToTop } from "~/components/page/back-to-top";
import { PageHero } from "~/components/page/page-hero";
import { PassCompare } from "~/components/pass/compare";
import { OfferCard } from "~/components/pass/offer-card";
import { DrillLink } from "~/components/theory-drill/drill-link";
import { THEORY_COURSE } from "~/content/theory/course";
import { signedInOf } from "~/lib/auth/gate.server";
import { useSession } from "~/lib/auth/session";
import { COURSE_LEVELS, levelDone } from "~/lib/board/curriculum";
import { levelFree } from "~/lib/board/paywall";
import { usePaywall } from "~/lib/board/use-paywall";
import { mapTotals, totalsLine } from "~/lib/learn/course-map";
import { stopFree } from "~/lib/lesson/theory-paywall";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { learnerSnapshot } from "~/lib/progress/snapshot.server";
import { learnerClientLoader } from "~/lib/progress/snapshot-phone";
import { SIGN_COUNT } from "~/lib/road-signs";
import { useCourseProgress } from "~/lib/use-course-progress";

import type { Route } from "./+types/learn";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Your course · DriveRush" },
    {
      name: "description",
      content:
        "Everything to study for your NTSA test on one page: the Model Town Board, the road signs and driving theory, what you have done and what is next.",
    },
    { name: "robots", content: "noindex, follow" },
  ];
}

/**
 * The learner's data, streamed: the page's frame goes out at once with a
 * skeleton, the cards follow in the same response (`~/lib/progress/snapshot`).
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const signedIn = signedInOf(context);
  return { snapshot: learnerSnapshot(request, signedIn) };
}

/** Moving here from another page: the phone's copy, at once and offline. */
export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
  return learnerClientLoader(serverLoader);
}

export default function LearnPage({ loaderData }: Route.ComponentProps) {
  return (
    <main className="relative pb-16 text-ink">
      <BackToTop />
      <PageHero
        size="md"
        align="start"
        eyebrow="Your course"
        title={
          <>
            Your road to the <em>NTSA test</em>
          </>
        }
        lede="The Model Town Board, the road signs and driving theory: where you stand, and what to do next."
        className="pb-6 sm:pb-8"
      />
      <WithSnapshot snapshot={loaderData.snapshot} fallback={<LearnSkeleton />}>
        <LearnBody />
      </WithSnapshot>
    </main>
  );
}

function LearnBody() {
  const session = useSession();
  const saved = useCourseProgress();
  const theory = useTheoryProgress({ server: true });
  const paywall = usePaywall();
  /** Locks show: passes are on sale and this learner has none. */
  const walls = paywall.ready && !paywall.full;
  const ready = saved !== null && theory.ready;
  const totals = mapTotals([
    ...COURSE_LEVELS.map((level) => ({
      done: saved ? levelDone(level, saved) : false,
      free: levelFree(level),
    })),
    ...theory.stops.map((stop) => ({
      done: stop.state === "done",
      free: stopFree(stop),
    })),
  ]);

  return (
    <>
      <div className="mx-auto grid w-full max-w-5xl items-start gap-4 px-5 sm:px-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)] lg:gap-6">
        <div className="grid gap-4 lg:sticky lg:top-20 lg:order-2">
          <PassStatusCard />
          <OfferCard className="text-left" />
        </div>
        <ReadinessOverview
          className="lg:order-1"
          board={saved}
          theoryNext={theory.next}
          lessonsDone={theory.done}
          lessonsTotal={theory.total}
          theoryReady={theory.ready}
          skills={theory.skills}
          totals={ready ? totalsLine(totals, walls) : null}
        />
      </div>

      <section
        id="learn-board"
        aria-labelledby="learn-board-title"
        className={SECTION}
      >
        <SectionHead
          id="learn-board-title"
          title={BOARD_SECTION.title}
          line={BOARD_SECTION.line}
        />
        <LevelPicker stripClassName="top-16" showFree />
      </section>

      <section
        id="learn-signs"
        aria-labelledby="learn-signs-title"
        className={SECTION}
      >
        <SectionHead
          id="learn-signs-title"
          title="Road signs"
          line={`Two trainers to learn them, and a page for each of the ${SIGN_COUNT}.`}
        />
        <LearnSigns walls={walls} guest={session.status === "signed-out"} />
      </section>

      <section
        id="learn-theory"
        aria-labelledby="learn-theory-title"
        className={cn(SECTION, "max-w-3xl")}
      >
        <SectionHead
          id="learn-theory-title"
          title="Driving theory"
          line={`${THEORY_COURSE.chapters.length} chapters, each ending in its road test, and the questions drilled out loud.`}
        />
        <DrillLink className="mb-5" />
        <ShowFreeContext.Provider value={walls}>
          <CourseTree
            chapters={THEORY_COURSE.chapters}
            stops={theory.stops}
            ready={theory.ready}
            arrive={false}
          />
        </ShowFreeContext.Provider>
      </section>

      {walls ? (
        <section
          id="learn-pass"
          aria-labelledby="learn-pass-title"
          className={cn(SECTION, "max-w-3xl")}
        >
          <SectionHead
            id="learn-pass-title"
            title="Free, and with a pass"
            line="Everything above with a lock opens with one pass."
          />
          <PassCompare />
          <div className="mt-6 flex justify-center">
            <Button asChild variant="rush" className="rounded-full">
              <Link to="/pass">
                See what a pass costs
                <Icon icon={ArrowRightIcon} size={15} />
              </Link>
            </Button>
          </div>
        </section>
      ) : null}
    </>
  );
}
