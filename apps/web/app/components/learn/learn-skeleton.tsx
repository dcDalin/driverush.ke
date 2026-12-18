/**
 * The course map's skeletons (owner, 2026-12-05): each drawn from the
 * real card's frame (`learn-frames.ts`) the size of what replaces it, so
 * nothing on the first screen moves when the learner's snapshot streams
 * in, on a phone, a tablet and a desktop. Fixed words (the eyebrow, the
 * three parts' names, the board section's heading) are drawn for real;
 * only what the progress decides is a skeleton.
 */
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";

import {
  PART_NAMES,
  PASS_SHELL,
  READINESS_CARD,
  READINESS_EYEBROW,
} from "./learn-frames";
import { BOARD_SECTION, LEARN_SECTION, SectionHead } from "./learn-section";

/** On a card's own surface the skeleton is drawn in the line colour. */
const BONE = "bg-line";

/**
 * The pass card's place, as most learners see it (no pass): the badge,
 * "Your pass", "Free levels" (22px), its line (two lines of 14px on a
 * phone and in the desktop's side column, one in between) and the button.
 */
export function PassStatusSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(PASS_SHELL, "border-line bg-surface", className)}
    >
      <div className="flex items-start gap-3">
        <Skeleton
          className={cn("mt-0.5 size-10 shrink-0 rounded-full", BONE)}
        />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex h-[18.75px] items-center">
            <Skeleton className={cn("h-2.5 w-20 rounded-full", BONE)} />
          </span>
          <span className="flex h-[27.5px] items-center">
            <Skeleton className={cn("h-5 w-32 rounded-full", BONE)} />
          </span>
          <span className="mt-1 grid h-[38.5px] content-center gap-2 sm:h-[19.25px] lg:h-[38.5px]">
            <Skeleton className={cn("h-3 w-full rounded-full", BONE)} />
            <Skeleton
              className={cn("h-3 w-2/3 rounded-full sm:hidden lg:block", BONE)}
            />
          </span>
        </div>
      </div>
      <Skeleton className={cn("h-9 w-52 rounded-full", BONE)} />
    </div>
  );
}

/**
 * The readiness card's place: the ring, its eyebrow, the stage (26 to
 * 34px) and the verdict, the button, the three parts with their bars, the
 * mock test chip and the totals line.
 */
export function ReadinessSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn(READINESS_CARD, className)}>
      <div className="flex items-center gap-4 sm:gap-5">
        <Skeleton
          className={cn(
            "size-[92px] shrink-0 rounded-full sm:size-[108px]",
            BONE,
          )}
        />
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
            {READINESS_EYEBROW}
          </p>
          <span className="flex h-[calc(clamp(26px,3.6vw,34px)*1.08)] items-center">
            <Skeleton className={cn("h-[0.8em] w-40 rounded-full", BONE)} />
          </span>
          {/* The verdict: three lines of 14.5px on a phone, two above. */}
          <span className="grid h-[59.81px] content-center gap-2 sm:h-[39.88px]">
            <Skeleton className={cn("h-3 w-full rounded-full", BONE)} />
            <Skeleton className={cn("h-3 w-full rounded-full", BONE)} />
            <Skeleton
              className={cn("h-3 w-1/2 rounded-full sm:hidden", BONE)}
            />
          </span>
        </div>
      </div>
      <Skeleton
        className={cn(
          "h-13 w-full rounded-full sm:w-72 sm:justify-self-start",
          BONE,
        )}
      />
      <ol className="m-0 grid list-none gap-2.5 p-0">
        {(["board", "signs", "theory"] as const).map((part) => (
          <li
            key={part}
            className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface px-3.5 py-3"
          >
            <Skeleton className={cn("size-10 rounded-xl", BONE)} />
            <span className="grid min-w-0 gap-0.5">
              {/* Its name and percent (15px), as one line. */}
              <span className="flex h-[22.5px] items-center justify-between gap-2">
                <span className="truncate text-[15px] font-semibold text-ink">
                  {PART_NAMES[part]}
                </span>
                <span className="flex h-[22.5px] items-center">
                  <Skeleton className={cn("h-3.5 w-9 rounded-full", BONE)} />
                </span>
              </span>
              {/* Its detail (13px): theory's runs to two lines on a phone. */}
              <span
                className={cn(
                  "flex items-center",
                  part === "theory"
                    ? "h-[35.75px] sm:h-[17.88px]"
                    : "h-[17.88px]",
                )}
              >
                <Skeleton className={cn("h-2.5 w-36 rounded-full", BONE)} />
              </span>
            </span>
            <Skeleton className={cn("size-[18px] rounded-full", BONE)} />
            <Skeleton className={cn("col-span-3 h-2 rounded-full", BONE)} />
          </li>
        ))}
      </ol>
      <Skeleton className={cn("h-8 w-60 max-w-full rounded-full", BONE)} />
      <div className="flex h-[33.25px] items-end border-t border-line pt-3">
        <span className="flex h-[20.25px] items-center">
          <Skeleton className={cn("h-3 w-56 rounded-full", BONE)} />
        </span>
      </div>
    </div>
  );
}

/** Everything under the course map's heading, while the snapshot streams. */
export function LearnSkeleton() {
  return (
    <SkeletonGroup label="Loading your course">
      <div className="mx-auto grid w-full max-w-5xl items-start gap-4 px-5 sm:px-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)] lg:gap-6">
        <div className="grid gap-4 lg:sticky lg:top-20 lg:order-2">
          <PassStatusSkeleton />
        </div>
        <ReadinessSkeleton className="lg:order-1" />
      </div>
      <div className={LEARN_SECTION}>
        <SectionHead title={BOARD_SECTION.title} line={BOARD_SECTION.line} />
        <div aria-hidden className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      </div>
    </SkeletonGroup>
  );
}
