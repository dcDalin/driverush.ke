/**
 * `/theory`: the driving theory course, Gonasi's way (owner, 2026-12-02),
 * in the clean look (owner, 2026-12-03): the page's top (`PageHero`), one
 * card with Continue and how far the learner is, today and the practice
 * cards, then every chapter with its lessons and road test
 * (`course-tree/`), as a path or as cards, in one centred column. Behind
 * `VITE_THEORY`.
 */
import * as React from "react";
import { data } from "react-router";

import { SiteNav } from "~/components/brand/site-nav";
import { CourseStart } from "~/components/course/course-start";
import { CourseTree } from "~/components/lesson/course-tree/course-tree";
import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import { OfflineNote } from "~/components/lesson/offline-note";
import { PracticeCards } from "~/components/lesson/practice-cards";
import { ProgressRing } from "~/components/lesson/progress-ring";
import { TheoryToday } from "~/components/lesson/theory-today";
import { PageHero } from "~/components/page/page-hero";
import { THEORY_COURSE } from "~/content/theory/course";
import { weightPercent } from "~/lib/lesson/course-progress";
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
  const { ready, stops, next, done, total } = useTheoryProgress({
    server: true,
  });

  // The stop Continue opens is the likely next tap: have its lesson here,
  // once the page itself is in (the page loaded, a few seconds gone, the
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

  const plates = stops.filter(
    (s) => s.kind === "road_test" && s.state === "done",
  ).length;
  const ring = (
    <ProgressRing
      done={done}
      total={total}
      percent={weightPercent(stops)}
      plates={plates}
      chapters={THEORY_COURSE.chapters.length}
    />
  );

  return (
    <>
      <SiteNav />
      <main className="pb-24 text-ink">
        {/* The same opening as the board's and the signs' pages: what it
            is, then one card with the one button. The lede is kept for
            everyone: the page is drawn as a new guest first, and taking it
            away once progress is read pushed the lessons up and down. */}
        <PageHero
          size="md"
          eyebrow="Driving theory course"
          title={
            <>
              {THEORY_COURSE.title} <em>you play.</em>
            </>
          }
          lede="Short lessons on what the NTSA test asks, one decision at a time. Built on the NTSA Learner Driver Handbook."
        >
          <div className="mx-auto grid w-full max-w-xl gap-4 text-left">
            {next ? (
              <CourseStart
                course={null}
                href={next.href}
                label={
                  next.kind === "road_test"
                    ? `Road test: ${next.chapter.title}`
                    : `${next.inProgress ? "Continue" : "Start"}: ${next.lesson.title}`
                }
                lead={ring}
              />
            ) : (
              <div className="rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
                {ring}
              </div>
            )}
            <TheoryToday lessonsDone={done} lessonsTotal={total} />
            <PracticeCards className="mt-0 sm:grid-cols-2" />
            <OfflineNote className="justify-center text-center" />
          </div>
        </PageHero>

        <div className="mx-auto w-full max-w-3xl px-5 pt-6 sm:px-9">
          <CourseTree
            chapters={THEORY_COURSE.chapters}
            stops={stops}
            ready={ready}
          />
        </div>
      </main>
    </>
  );
}
