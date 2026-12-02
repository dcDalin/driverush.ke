/**
 * `/theory`: the driving theory course as a road (`theory-road.tsx`): each
 * chapter a stretch under its gantry, lessons as stops, the road test at
 * its end, and a car in a driving school's livery that drives to the next
 * stop when the learner comes back from finishing one. On a phone the road
 * runs under Continue and the practice cards; on a wide screen it runs
 * beside them, and they stay in view. Behind `VITE_THEORY`.
 */
import * as React from "react";
import { data } from "react-router";

import { SiteNav } from "~/components/brand/site-nav";
import { CourseStart } from "~/components/course/course-start";
import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import { OfflineNote } from "~/components/lesson/offline-note";
import { PracticeCards } from "~/components/lesson/practice-cards";
import { ProgressRing } from "~/components/lesson/road/progress-ring";
import { SchoolCarCard } from "~/components/lesson/road/school-car-card";
import { TheoryRoad } from "~/components/lesson/road/theory-road";
import { THEORY_COURSE } from "~/content/theory/course";
import { useVisitSponsor } from "~/lib/board/sponsor-visit";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";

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

  // The stop Continue opens is the likely next tap: have its lesson here,
  // once the road itself is in (the page loaded, a few seconds gone, the
  // tab on screen and the phone idle), so it never competes with it.
  const nextFile = next?.kind === "lesson" ? next.lesson.file : undefined;
  React.useEffect(() => {
    if (!nextFile) return;
    let timer = 0;
    let idle = 0;
    const warm = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", warm);
      idle = window.requestIdleCallback
        ? window.requestIdleCallback(() => warmLessonWhole(nextFile), {
            timeout: 4000,
          })
        : window.setTimeout(() => warmLessonWhole(nextFile), 600);
    };
    const start = () => {
      timer = window.setTimeout(() => {
        if (document.visibilityState === "visible") warm();
        else document.addEventListener("visibilitychange", warm);
      }, 3000);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", start);
      document.removeEventListener("visibilitychange", warm);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [nextFile]);

  return (
    <>
      <SiteNav />
      <main className="mx-auto grid w-full max-w-5xl gap-x-12 px-4 pt-8 pb-24 text-ink lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:px-9">
        <div className="lg:sticky lg:top-24 lg:self-start">
          {/* The same opening as the board's and the signs' pages: what it
              is, then one card with the one button. */}
          <p className="m-0 font-sans text-[10.5px] font-medium tracking-wider text-ink-3 uppercase">
            Driving theory course
          </p>
          <h1 className="m-0 mt-3 font-display text-[clamp(34px,6.4vw,52px)] leading-[0.94] font-semibold tracking-tighter [&_em]:font-serif [&_em]:font-normal [&_em]:text-rush">
            {THEORY_COURSE.title} <em>you play.</em>
          </h1>
          {/* Kept for everyone: the page is drawn as a new guest first, and
              taking this away once progress is read pushed the road up and
              down on a phone. */}
          <p className="m-0 mt-4 max-w-xl font-serif text-[clamp(17px,2.2vw,20px)] leading-snug text-ink-2">
            Short lessons on what the NTSA test asks, one decision at a time.
            Built on the NTSA Learner Driver Handbook.
          </p>
          {next ? (
            <CourseStart
              course={null}
              href={next.href}
              label={
                next.kind === "road_test"
                  ? `Road test: ${next.chapter.title}`
                  : `${next.inProgress ? "Continue" : "Start"}: ${next.lesson.title}`
              }
              className="mt-5"
            >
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
            </CourseStart>
          ) : (
            <div className="mt-5 rounded-soft border border-ink/25 bg-surface p-4 sm:p-5">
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
          )}
          {/* On a phone these come after the road: they appear once
              progress is read, and above it they pushed the road down. */}
          <OfflineNote className="mt-3 hidden lg:flex" />
          <PracticeCards className="mt-6 hidden lg:grid lg:grid-cols-1" />
          <SchoolCarCard sponsor={sponsor} className="mt-6 hidden lg:block" />
        </div>

        <div className="mt-8 lg:mt-0">
          <TheoryRoad
            chapters={THEORY_COURSE.chapters}
            stops={stops}
            ready={ready}
            follow
          />
          <OfflineNote className="mx-auto mt-5 max-w-[30rem] lg:hidden" />
          <PracticeCards className="mx-auto mt-5 max-w-[30rem] lg:hidden" />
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
