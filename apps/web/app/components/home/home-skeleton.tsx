/**
 * `/home` while the learner's progress streams in (owner, 2026-12-05:
 * nothing may shift as it loads). Laid out as a returning learner's home
 * (`home-today.tsx`) from the same frames: what is known without the
 * progress is drawn for real (their name from the wall's profile, the
 * headings, the courses' names and lines, the stats' labels, the
 * Leaderboards row), and only what the progress decides is a skeleton.
 * Picture boxes keep their ratios, so it fits a phone, a tablet and a
 * desktop alike.
 *
 * What it cannot know stays out: the NTSA test date card (after a few
 * levels until a date is set, and after the test day), an offer, theory's
 * own card. Those land below the course card when the learner has them.
 */
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";

import { COURSE_START_FRAME } from "~/components/course/course-start";
import { LeaderboardRowLink } from "~/components/leaderboard/leaderboard-row-link";
import { useMe } from "~/lib/auth/use-me";

import { TILE } from "./course-tile";
import { ACCOUNT_ROW } from "./home-account";
import { COURSE_WORDS } from "./home-today";

/** On a frame's own surface the skeleton is drawn in the line colour. */
const BONE = "bg-line";

/** The usual quick links' widths: today's drive, Free drive, the map. */
const CHIP_WIDTHS = ["w-[240px]", "w-[112px]", "w-[161px]"];

export function HomeSkeleton() {
  const me = useMe();
  const name = me?.fullName?.trim().split(/\s+/)[0] ?? null;
  return (
    <SkeletonGroup
      label="Loading your home"
      className="mx-auto w-full max-w-xl px-5 pt-8 pb-10 sm:pt-14"
    >
      {name ? (
        <p className="m-0 mb-2 text-[14px] font-semibold text-ink-3">
          Welcome back, {name}
        </p>
      ) : (
        <span className="mb-2 flex h-[21px] items-center">
          <Skeleton className="h-3 w-40 rounded-full" />
        </span>
      )}
      <h1 className="m-0 mb-6 font-headline text-[clamp(36px,7vw,52px)] leading-[1.05] font-normal tracking-tight text-ink [&_em]:text-rush [&_em]:italic">
        What should we do <em>today?</em>
      </h1>

      <div aria-hidden className="grid gap-5">
        <div className={COURSE_START_FRAME}>
          {/* The picture, its 2:1 banner in a soft frame. */}
          <div className="overflow-hidden rounded-2xl border border-line">
            <Skeleton
              className={cn("aspect-[2/1] w-full rounded-none", BONE)}
            />
          </div>
          {/* The next level and "5 of 56" (15px, snug), then the bar. */}
          <div className="grid gap-2">
            <div className="flex h-[20.63px] items-center justify-between gap-3">
              <Skeleton className={cn("h-3.5 w-36 rounded-full", BONE)} />
              <Skeleton className={cn("h-3 w-12 rounded-full", BONE)} />
            </div>
            <Skeleton className={cn("h-2 w-full rounded-full", BONE)} />
          </div>
          {/* Continue, the page's one button. */}
          <Skeleton className={cn("h-14 w-full rounded-full", BONE)} />
          {/* The numbers, under their real labels so they wrap the same. */}
          <dl className="m-0 grid grid-cols-3 gap-2 rounded-2xl bg-paper-2 px-2 py-3 text-center">
            {["Board ready", "Days in a row", "Today"].map((label) => (
              <div key={label}>
                <dt className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                  {label}
                </dt>
                <dd className="m-0 mt-0.5 flex h-5 items-center justify-center">
                  <Skeleton className={cn("h-4 w-10 rounded-full", BONE)} />
                </dd>
              </div>
            ))}
          </dl>
          {/* "Car by" and the school. */}
          <div className="flex h-6 items-center justify-center">
            <Skeleton className={cn("h-3 w-48 rounded-full", BONE)} />
          </div>
        </div>
      </div>

      <div aria-hidden className="mt-6 flex flex-wrap gap-2.5">
        {CHIP_WIDTHS.map((width) => (
          <Skeleton
            key={width}
            className={cn("h-11 max-w-full rounded-full", width)}
          />
        ))}
      </div>

      <h2 className="m-0 mt-10 mb-4 font-headline text-[28px] leading-tight font-normal tracking-tight text-ink">
        Your other courses
      </h2>
      <div aria-hidden className="grid gap-3">
        {(["signs", "theory"] as const).map((course) => (
          <div key={course} className={TILE.frame}>
            <span className={TILE.picture}>
              <Skeleton className={cn("size-full rounded-none", BONE)} />
            </span>
            <span className={TILE.body}>
              <span className={TILE.title}>{COURSE_WORDS[course].title}</span>
              <span className={TILE.line}>{COURSE_WORDS[course].line}</span>
              {/* How far: the bar and "12 of 145 signs known" (12.5px). */}
              <span className="mt-0.5 grid gap-1">
                <Skeleton className={cn("h-1.5 w-full rounded-full", BONE)} />
                <span className="flex h-[18.75px] items-center">
                  <Skeleton className={cn("h-2.5 w-28 rounded-full", BONE)} />
                </span>
              </span>
              {/* The action, "Continue" (14.5px). */}
              <span className="mt-1 flex h-[21.75px] items-center">
                <Skeleton className={cn("h-3 w-24 rounded-full", BONE)} />
              </span>
            </span>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-4">
        {/* The way to the pass, as most learners see it: "Get the full
            course" and a line under it (three lines of 14px on a phone,
            two from a tablet up). */}
        <div aria-hidden className={ACCOUNT_ROW}>
          <Skeleton className={cn("size-[18px] shrink-0 rounded-full", BONE)} />
          <span className="grid h-[63px] min-w-0 flex-1 content-center gap-2 sm:h-[42px]">
            <Skeleton className={cn("h-3 w-2/5 rounded-full", BONE)} />
            <Skeleton className={cn("h-3 w-full rounded-full", BONE)} />
            <Skeleton
              className={cn("h-3 w-1/2 rounded-full sm:hidden", BONE)}
            />
          </span>
        </div>
        <LeaderboardRowLink />
      </div>
    </SkeletonGroup>
  );
}
