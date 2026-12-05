/**
 * The course map's skeletons (owner, 2026-12-05), drawn the size of what
 * replaces them so nothing jumps: the pass card, the readiness card and the
 * first section, while the learner's snapshot streams in.
 */
import {
  Skeleton,
  SkeletonCard,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
} from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

/** The pass card's place: badge, a line, the days, the bar. */
export function PassStatusSkeleton({ className }: { className?: string }) {
  return (
    <SkeletonCard className={cn("min-h-[124px] gap-3 p-4 sm:p-5", className)}>
      <div className="flex items-start gap-3">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="grid flex-1 gap-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-3.5 w-44" />
        </div>
      </div>
      <Skeleton className="h-2.5 w-full rounded-full" />
    </SkeletonCard>
  );
}

/** The readiness card's place: the ring, its words, the button, three parts. */
export function ReadinessSkeleton({ className }: { className?: string }) {
  return (
    <SkeletonCard className={cn("gap-5 p-5 sm:p-6", className)}>
      <div className="flex items-center gap-4 sm:gap-5">
        <Skeleton className="size-[92px] shrink-0 rounded-full sm:size-[108px]" />
        <div className="grid flex-1 gap-2">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-8 w-44" />
          <SkeletonText lines={2} />
        </div>
      </div>
      <Skeleton className="h-11 w-full rounded-full sm:w-60" />
      <SkeletonRows rows={3} />
      <Skeleton className="h-8 w-48 rounded-full" />
    </SkeletonCard>
  );
}

/** Everything under the course map's heading, while the snapshot streams. */
export function LearnSkeleton() {
  return (
    <SkeletonGroup label="Loading your course">
      <div className="mx-auto grid w-full max-w-5xl items-start gap-4 px-5 sm:px-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)] lg:gap-6">
        <PassStatusSkeleton className="lg:order-2" />
        <ReadinessSkeleton className="lg:order-1" />
      </div>
      <div className="mx-auto w-full max-w-5xl px-5 pt-12 sm:px-9">
        <Skeleton className="mb-3 h-9 w-72 max-w-full" />
        <Skeleton className="mb-6 h-4 w-64 max-w-full" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      </div>
    </SkeletonGroup>
  );
}
