/**
 * `/theory`: the driving theory course, Gonasi's way (owner, 2026-12-02),
 * in the clean look (owner, 2026-12-03): the page's top (`PageHero`), one
 * card with Continue and how far the learner is, today and the practice
 * cards, then every chapter with its lessons and road test
 * (`course-tree/`), as a path or as cards, in one centred column.
 */
import * as React from "react";

import { CourseStart } from "~/components/course/course-start";
import { WithSnapshot } from "~/components/data/with-snapshot";
import { CourseTree } from "~/components/lesson/course-tree/course-tree";
import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import { OfflineNote } from "~/components/lesson/offline-note";
import { PracticeCards } from "~/components/lesson/practice-cards";
import { ProgressRing } from "~/components/lesson/progress-ring";
import { TheoryToday } from "~/components/lesson/theory-today";
import { PageHero } from "~/components/page/page-hero";
import {
  Skeleton,
  SkeletonCard,
  SkeletonGroup,
  SkeletonRows,
} from "~/components/ui/skeleton";
import { THEORY_COURSE } from "~/content/theory/course";
import { signedInOf } from "~/lib/auth/gate.server";
import { weightPercent } from "~/lib/lesson/course-progress";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import type { SiteHandle } from "~/lib/nav";
import { learnerSnapshot } from "~/lib/progress/snapshot.server";
import { learnerClientLoader } from "~/lib/progress/snapshot-phone";

import type { Route } from "./+types/theory";

/**
 * The course's outline is code; the learner's progress streams in with the
 * page (`~/lib/progress/snapshot`): the frame at once with a skeleton, then
 * the course card and chapters in the same response.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const signedIn = signedInOf(context);
  return { snapshot: learnerSnapshot(request, signedIn) };
}

/** Moving here from another page: the phone's copy, at once and offline. */
export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
  return learnerClientLoader(serverLoader);
}

/** The course page ends with its chapters, no footer (`SiteHandle`). */
export const handle: SiteHandle = { footer: false };

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Driving theory · DriveRush" },
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function TheoryPage({ loaderData }: Route.ComponentProps) {
  return (
    <WithSnapshot snapshot={loaderData.snapshot} fallback={<TheorySkeleton />}>
      <TheoryBody />
    </WithSnapshot>
  );
}

/** The page's top: the same words with or without the learner's progress. */
function TheoryHero({ children }: { children: React.ReactNode }) {
  return (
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
        {children}
      </div>
    </PageHero>
  );
}

function TheorySkeleton() {
  return (
    <main className="pb-24 text-ink">
      <SkeletonGroup label="Loading your theory course">
        <TheoryHero>
          <SkeletonCard className="min-h-[148px]" />
          <Skeleton className="h-24 rounded-3xl" />
        </TheoryHero>
        <div className="mx-auto grid w-full max-w-3xl gap-3 px-5 pt-6 sm:px-9">
          <Skeleton className="h-8 w-56" />
          <SkeletonRows rows={5} />
        </div>
      </SkeletonGroup>
    </main>
  );
}

function TheoryBody() {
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
    <main className="pb-24 text-ink">
      {/* The same opening as the board's and the signs' pages: what it
          is, then one card with the one button. The lede is kept for
          everyone: the page is drawn as a new guest first, and taking it
          away once progress is read pushed the lessons up and down. */}
      <TheoryHero>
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
      </TheoryHero>

      <div className="mx-auto w-full max-w-3xl px-5 pt-6 sm:px-9">
        <CourseTree
          chapters={THEORY_COURSE.chapters}
          stops={stops}
          ready={ready}
        />
      </div>
    </main>
  );
}
