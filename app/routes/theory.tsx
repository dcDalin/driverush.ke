/**
 * `/theory`: the driving theory course as a road (`theory-path.tsx`): each
 * chapter a stretch with its lessons as stops and its road test at the end,
 * the next stop raised. Review and Mistakes sit above it. Behind
 * `VITE_THEORY` while the course is built.
 */
import { data, Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { PlayIcon } from "~/components/brand/icons";
import { SiteNav } from "~/components/brand/site-nav";
import { PracticeCards } from "~/components/lesson/practice-cards";
import { TheoryPath } from "~/components/lesson/theory-path";
import { Button } from "~/components/ui/button";
import { THEORY_COURSE } from "~/content/theory/course";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import type { Route } from "./+types/theory";

export function loader() {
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
  const { stops, next, done, total } = useTheoryProgress();

  return (
    <>
      <SiteNav />
      <main className="mx-auto w-full max-w-2xl px-4 pt-8 pb-24 text-ink">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          Course · {done} of {total} lessons done
        </p>
        <h1 className="m-0 mt-1 font-display text-[clamp(32px,6vw,44px)] leading-tight font-semibold">
          {THEORY_COURSE.title}
        </h1>
        <p className="m-0 mt-3 max-w-xl text-[17px] text-ink-2">
          Short lessons, one step at a time, on what the NTSA test asks. Based
          on the NTSA Learner Driver Handbook.
        </p>
        {next ? (
          <Button asChild variant="rush" size="lg" className="mt-5">
            <Link prefetch={linkPrefetch()} to={next.href}>
              <Icon icon={PlayIcon} size={18} />
              {next.kind === "road_test"
                ? `Road test: ${next.chapter.title}`
                : `${next.kind === "lesson" && next.inProgress ? "Continue" : "Start"}: ${next.lesson.title}`}
            </Link>
          </Button>
        ) : null}

        <PracticeCards />

        <div className="mt-10">
          <TheoryPath chapters={THEORY_COURSE.chapters} stops={stops} />
        </div>
      </main>
    </>
  );
}
