/**
 * `/learn`: the course map (owner, 2026-12-03). Everything a learner can
 * study on one page, in the owner's order: the Model Town Board's units and
 * levels, the road sign trainers, then theory's chapters and lessons. Each
 * shows its stars and best, done or next, and (for a learner without a
 * pass) whether it is free or opens with a pass, the same Pass chip as
 * everywhere. Locked things are shown, never hidden.
 *
 * Personal, but the same file for everyone: the server and the first paint
 * draw a new guest, and the learner's own progress is read from the phone
 * once the page runs (the board store, the sign stores, the theory store
 * and, signed in, the database's theory lessons), like `/theory`. No
 * loader: nothing here is asked of the server.
 */
import type * as React from "react";
import { Link } from "react-router";

import { LevelPicker } from "~/components/board/level-picker";
import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon } from "~/components/brand/icons";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { LearnSigns } from "~/components/learn/learn-signs";
import { CourseTree } from "~/components/lesson/course-tree/course-tree";
import { ShowFreeContext } from "~/components/lesson/course-tree/use-stop";
import { PageHero } from "~/components/page/page-hero";
import { PassCompare } from "~/components/pass/compare";
import { OfferCard } from "~/components/pass/offer-card";
import { Button } from "~/components/ui/button";
import { THEORY_COURSE } from "~/content/theory/course";
import { useSession } from "~/lib/auth/session";
import { COURSE_LEVELS, doneCount, levelDone } from "~/lib/board/curriculum";
import { COURSE_UNITS, levelFree } from "~/lib/board/paywall";
import { usePaywall } from "~/lib/board/use-paywall";
import { mapTotals, totalsLine } from "~/lib/learn/course-map";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { stopFree } from "~/lib/lesson/theory-paywall";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { useCourseProgress } from "~/lib/use-course-progress";
import { cn } from "~/lib/utils";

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

const SECTION = "mx-auto w-full max-w-5xl scroll-mt-20 px-5 pt-12 sm:px-9";

export default function LearnPage() {
  const session = useSession();
  const saved = useCourseProgress();
  const theory = useTheoryProgress({ server: true });
  const paywall = usePaywall();
  const theoryShown = theoryOn();
  /** Locks show: passes are on sale and this learner has none. */
  const walls = paywall.on && paywall.ready && !paywall.full;
  const ready = saved !== null && theory.ready;
  const totals = mapTotals([
    ...COURSE_LEVELS.map((level) => ({
      done: saved ? levelDone(level, saved) : false,
      free: levelFree(level),
    })),
    ...(theoryShown
      ? theory.stops.map((stop) => ({
          done: stop.state === "done",
          free: stopFree(stop),
        }))
      : []),
  ]);
  const boardDone = saved ? doneCount(saved) : 0;

  return (
    <>
      <SiteNav />
      <main className="pb-16 text-ink">
        <PageHero
          size="md"
          eyebrow="Your course"
          title={
            <>
              Everything you can <em>learn</em>
            </>
          }
          lede={
            theoryShown
              ? "The Model Town Board, the road signs and driving theory, on one page."
              : "The Model Town Board and the road signs, on one page."
          }
        >
          <div className="mx-auto grid w-full max-w-xl gap-4">
            <p
              data-totals
              aria-live="polite"
              className="m-0 min-h-7 text-center text-[17px] font-semibold text-ink"
            >
              {ready ? totalsLine(totals, walls) : null}
            </p>
            <nav
              aria-label="Parts of the course"
              className="flex flex-wrap justify-center gap-2"
            >
              <Jump to="#learn-board">
                Board · {boardDone}/{COURSE_LEVELS.length}
              </Jump>
              <Jump to="#learn-signs">Road signs</Jump>
              {theoryShown ? (
                <Jump to="#learn-theory">
                  Theory · {theory.done}/{theory.total}
                </Jump>
              ) : null}
            </nav>
            <OfferCard className="text-left" />
          </div>
        </PageHero>

        <section
          id="learn-board"
          aria-labelledby="learn-board-title"
          className={SECTION}
        >
          <SectionHead
            id="learn-board-title"
            title="The Model Town Board"
            line={`${COURSE_LEVELS.length} levels in ${COURSE_UNITS.length} units, then the mock test.`}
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
            line="Two trainers to learn them, and every sign's own page."
          />
          <LearnSigns walls={walls} guest={session.status === "signed-out"} />
        </section>

        {theoryShown ? (
          <section
            id="learn-theory"
            aria-labelledby="learn-theory-title"
            className={cn(SECTION, "max-w-3xl")}
          >
            <SectionHead
              id="learn-theory-title"
              title="Driving theory"
              line={`${THEORY_COURSE.chapters.length} chapters, each ending in its road test.`}
            />
            <ShowFreeContext.Provider value={walls}>
              <CourseTree
                chapters={THEORY_COURSE.chapters}
                stops={theory.stops}
                ready={theory.ready}
                arrive={false}
              />
            </ShowFreeContext.Provider>
          </section>
        ) : null}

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
      </main>
      <SiteFooter />
    </>
  );
}

function SectionHead({
  id,
  title,
  line,
}: {
  id: string;
  title: string;
  line: string;
}) {
  return (
    <header className="mb-6">
      <h2
        id={id}
        className="m-0 font-headline text-[clamp(32px,4.4vw,44px)] leading-[1.08] font-normal tracking-tight text-ink"
      >
        {title}
      </h2>
      <p className="m-0 mt-1.5 text-[15.5px] text-ink-3">{line}</p>
    </header>
  );
}

function Jump({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Button
      asChild
      variant="paper"
      size="sm"
      className="rounded-full px-4 tabular-nums"
    >
      <a href={to}>{children}</a>
    </Button>
  );
}
