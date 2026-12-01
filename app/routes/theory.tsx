/**
 * `/theory`: the driving theory course as a road (`theory-road.tsx`): each
 * chapter a stretch under its gantry, lessons as stops, the road test at
 * its end, and a car in a driving school's livery that drives to the next
 * stop when the learner comes back from finishing one. On a phone the road
 * runs under Continue and the practice cards; on a wide screen it runs
 * beside them, and they stay in view. Behind `VITE_THEORY`.
 */
import * as React from "react";
import { data, Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { PlayIcon } from "~/components/brand/icons";
import { SiteNav } from "~/components/brand/site-nav";
import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import { OfflineNote } from "~/components/lesson/offline-note";
import { PracticeCards } from "~/components/lesson/practice-cards";
import { ProgressRing } from "~/components/lesson/road/progress-ring";
import { SchoolCarCard } from "~/components/lesson/road/school-car-card";
import { TheoryRoad } from "~/components/lesson/road/theory-road";
import { Button } from "~/components/ui/button";
import { THEORY_COURSE } from "~/content/theory/course";
import { useVisitSponsor } from "~/lib/board/sponsor-visit";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import type { Route } from "./+types/theory";

export function loader() {
  if (!theoryOn()) throw data("Not found", { status: 404 });
  return null;
}

/**
 * The page is the course's outline (code) and the learner's own progress
 * (on the phone): a move here asks the server nothing.
 */
export function clientLoader() {
  if (!theoryOn()) throw data("Not found", { status: 404 });
  return null;
}

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Driving theory · DriveRush" },
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function TheoryPage() {
  const { ready, stops, next, done, total } = useTheoryProgress();
  const sponsor = useVisitSponsor();

  // The stop Continue opens is the likely next tap: have its lesson here.
  const nextFile = next?.kind === "lesson" ? next.lesson.file : undefined;
  React.useEffect(() => {
    if (!nextFile) return;
    const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 600));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    const handle = idle(() => warmLessonWhole(nextFile));
    return () => cancel(handle);
  }, [nextFile]);

  return (
    <>
      <SiteNav />
      <main className="mx-auto grid w-full max-w-5xl gap-x-12 px-4 pt-8 pb-24 text-ink lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:px-9">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
            Course
          </p>
          <h1 className="m-0 mt-1 font-display text-[clamp(32px,6vw,44px)] leading-tight font-semibold">
            {THEORY_COURSE.title}
          </h1>
          {/* Said once: a learner who has begun came for the road. */}
          {done === 0 ? (
            <p className="m-0 mt-3 max-w-xl text-[17px] text-ink-2">
              Short lessons, one step at a time, on what the NTSA test asks.
              Based on the NTSA Learner Driver Handbook.
            </p>
          ) : null}
          <div className="mt-5">
            <ProgressRing
              done={done}
              total={total}
              plates={
                stops.filter(
                  (s) => s.kind === "road_test" && s.state === "done",
                ).length
              }
              chapters={THEORY_COURSE.chapters.length}
            />
          </div>
          <OfflineNote className="mt-3" />
          {next ? (
            <Button
              asChild
              variant="rush"
              size="lg"
              className="mt-5 w-full sm:w-auto"
            >
              <Link prefetch={linkPrefetch()} to={next.href}>
                <Icon icon={PlayIcon} size={18} />
                {next.kind === "road_test"
                  ? `Road test: ${next.chapter.title}`
                  : `${next.inProgress ? "Continue" : "Start"}: ${next.lesson.title}`}
              </Link>
            </Button>
          ) : null}
          <PracticeCards className="mt-6 lg:grid-cols-1" />
          <SchoolCarCard sponsor={sponsor} className="mt-6 hidden lg:block" />
        </div>

        <div className="mt-8 lg:mt-0">
          <TheoryRoad
            chapters={THEORY_COURSE.chapters}
            stops={stops}
            ready={ready}
            follow
          />
          {/* On a phone the school's card comes after the road. */}
          <SchoolCarCard
            sponsor={sponsor}
            className="mx-auto mt-5 max-w-[30rem] lg:hidden"
          />
        </div>
      </main>
    </>
  );
}
