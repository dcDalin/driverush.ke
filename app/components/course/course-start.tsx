/**
 * The card a course's own page opens with, the same on all three: the
 * course's picture (`course-cover.tsx`), one button that starts it or
 * carries on, and how far this learner is. It is the page's one main
 * action; everything else on the page is quieter.
 *
 * On a phone the picture is a banner across the top; from `sm` up it sits
 * beside the button. The theory page has no picture here: its chapters,
 * right beside this card, are its picture.
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { PlayIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

import { CourseCover, type CourseId } from "./course-cover";

/** A course's picture, framed for where it is: a banner, then a tile. */
export function CoursePicture({
  course,
  className,
}: {
  course: CourseId;
  className?: string;
}) {
  return (
    <span className={cn("block overflow-hidden", className)}>
      <CourseCover
        course={course}
        view="banner"
        className="aspect-[2/1] transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none sm:hidden"
      />
      <CourseCover
        course={course}
        className="hidden h-full min-h-44 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none sm:block"
      />
    </span>
  );
}

export function CourseStart({
  course,
  href,
  label,
  progress,
  children,
  className,
  onStart,
}: {
  /** Whose picture to show; none on the theory page. */
  course: CourseId | null;
  href: string;
  /** The button's words: "Start level 1", "Continue: level 9". */
  label: React.ReactNode;
  /** What is next, and how far the learner is. */
  progress?: { next: string; done: number; total: number; unit: string };
  /** More under the progress: a learner's numbers, a credit. */
  children?: React.ReactNode;
  className?: string;
  onStart?: () => void;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-soft border border-ink/25 bg-surface",
        course && "sm:grid sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]",
        className,
      )}
    >
      {course ? (
        // The button is the link that is read out. This is the same way in
        // for anyone who taps the picture.
        <Link
          prefetch={linkPrefetch()}
          to={href}
          aria-hidden
          tabIndex={-1}
          onClick={onStart}
          className="group block outline-none"
        >
          <CoursePicture course={course} className="h-full" />
        </Link>
      ) : null}
      <div className="grid content-center gap-3 p-4 sm:p-5">
        <Button asChild variant="rush" size="lg" className="w-full">
          <Link prefetch={linkPrefetch()} to={href} onClick={onStart}>
            <Icon icon={PlayIcon} size={18} />
            {label}
          </Link>
        </Button>
        {progress ? (
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-[14px] leading-snug font-bold text-ink">
                {progress.next}
              </span>
              <span className="shrink-0 font-mono text-[10.5px] font-bold tracking-widest text-ink-3 uppercase tabular-nums">
                {progress.done} of {progress.total}
              </span>
            </div>
            <Progress
              value={(progress.done / Math.max(1, progress.total)) * 100}
              tone="green"
              showTicks={false}
              aria-label={`${progress.unit} done`}
              className="h-2.5"
            />
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}
