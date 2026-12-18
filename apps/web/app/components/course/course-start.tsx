/**
 * The card a course's own page opens with, the same on all three, in the
 * clean look (owner, 2026-12-03; home's course card is its twin): the
 * course's picture (`course-cover.tsx`) in a soft frame, how far this
 * learner is, and one rush pill that starts the course or carries on. It
 * is the page's one main action; everything else on the page is quieter.
 *
 * The theory page has no picture here: its chapters, right under this
 * card, are its picture. It puts its progress ring over the button
 * (`lead`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlayIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Progress } from "@workspace/ui/components/ui/progress";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { linkPrefetch } from "~/lib/ui/link-prefetch";

import { CourseCover, type CourseId } from "./course-cover";

/** A course's picture, framed for where it is: a banner, then a tile. */
export function CoursePicture({
  course,
  priority = false,
  className,
}: {
  course: CourseId;
  /** The page's largest first paint: fetched first (`CourseCover`). */
  priority?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("block overflow-hidden", className)}>
      <CourseCover
        course={course}
        view="banner"
        priority={priority}
        className="aspect-[2/1] transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none sm:hidden"
      />
      <CourseCover
        course={course}
        priority={priority}
        className="hidden h-full min-h-44 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none sm:block"
      />
    </span>
  );
}

/** The card's frame, shared with home's skeleton (`home-skeleton.tsx`). */
export const COURSE_START_FRAME =
  "mx-auto flex w-full max-w-xl flex-col gap-4 rounded-3xl border border-line bg-surface p-4 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5";

export function CourseStart({
  course,
  href,
  label,
  progress,
  lead,
  children,
  className,
  pictureClassName = "aspect-[2/1]",
  onStart,
}: {
  /** Whose picture to show; none on the theory page. */
  course: CourseId | null;
  href: string;
  /** The button's words: "Start level 1", "Continue: level 9". */
  label: React.ReactNode;
  /** What is next, and how far the learner is. */
  progress?: { next: string; done: number; total: number; unit: string };
  /** Over the button, in place of a picture: the theory page's ring. */
  lead?: React.ReactNode;
  /** More under the button: a learner's numbers, a credit. */
  children?: React.ReactNode;
  className?: string;
  /** The picture's shape: shallower where the button must stay in view. */
  pictureClassName?: string;
  onStart?: () => void;
}) {
  return (
    <div className={cn(COURSE_START_FRAME, className)}>
      {course ? (
        // The button is the link that is read out. This is the same way in
        // for anyone who taps the picture.
        <Link
          prefetch={linkPrefetch()}
          to={href}
          aria-hidden
          tabIndex={-1}
          onClick={onStart}
          className="group block overflow-hidden rounded-2xl border border-line outline-none"
        >
          <CourseCover
            course={course}
            view="banner"
            // A course's start card leads its page: its picture is the
            // page's largest paint.
            priority
            className={cn(
              "transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none",
              pictureClassName,
            )}
          />
        </Link>
      ) : null}
      {lead}
      {progress ? (
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-3">
            {/* `data-course-progress`: held as a skeleton on the board's
                page until a returning learner's progress is read
                (`course-label.css`). */}
            <span
              data-course-progress
              className="min-w-0 text-[15px] leading-snug font-semibold text-ink"
            >
              {progress.next}
            </span>
            <span
              data-course-progress
              className="shrink-0 text-[13px] font-semibold text-ink-3 tabular-nums"
            >
              {progress.done} of {progress.total}
            </span>
          </div>
          <Progress
            data-course-progress
            value={(progress.done / Math.max(1, progress.total)) * 100}
            tone="green"
            showTicks={false}
            aria-label={`${progress.unit} done`}
            className="h-2"
          />
        </div>
      ) : null}
      <Button
        asChild
        variant="rush"
        size="xl"
        className="h-auto min-h-14 py-3 text-center whitespace-normal"
      >
        <Link prefetch={linkPrefetch()} to={href} onClick={onStart}>
          <Icon icon={PlayIcon} size={18} />
          {label}
        </Link>
      </Button>
      {children}
    </div>
  );
}
