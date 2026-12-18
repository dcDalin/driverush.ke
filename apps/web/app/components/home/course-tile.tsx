/**
 * One course on the home page: its picture (`course-cover.tsx`), its name,
 * a line, and where a tap takes you. The whole tile is the link, and its
 * action is said in words with an arrow, not a second big button: the
 * page's one button is above it (the first visit's Start, a returning
 * learner's Continue), and these are the other ways in.
 *
 * With `progress`, the tile says how far this learner is (a returning
 * learner's home). On a phone a tile is a row, picture beside words; from
 * `md` up, a card with the picture on top.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowRightIcon } from "@workspace/ui/components/icons/icons";
import { Progress } from "@workspace/ui/components/ui/progress";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { analytics } from "~/lib/analytics";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import { CourseCover, type CourseId } from "../course/course-cover";

/** The tile's parts, shared with home's skeleton (`home-skeleton.tsx`). */
export const TILE = {
  frame: cn(
    "group flex gap-3 overflow-hidden rounded-soft border border-ink/20 bg-surface p-2.5 text-ink no-underline outline-none",
    "md:flex-col md:gap-0 md:p-0",
  ),
  picture:
    "block aspect-[4/3] w-[40%] shrink-0 self-center overflow-hidden rounded-[10px] md:aspect-[16/10] md:w-full md:self-auto md:rounded-none",
  body: "flex min-w-0 flex-1 flex-col gap-1.5 py-1 pr-1 md:gap-2 md:p-4",
  title:
    "font-display text-[18px] leading-tight font-semibold tracking-tight md:text-[21px]",
  line: "text-[14px] leading-snug text-ink-2 md:flex-1 md:text-[14.5px]",
};

export function CourseTile({
  course,
  title,
  line,
  action,
  href,
  progress,
  surface,
  className,
}: {
  course: CourseId;
  title: string;
  line: string;
  /** What a tap does, as its button would say it: "Start level 1". */
  action: string;
  href: string;
  /** How far this learner is: what is done, of how many, and of what. */
  progress?: { done: number; total: number; unit: string };
  surface: "first_visit" | "returning";
  className?: string;
}) {
  const started = Boolean(progress && progress.done > 0);
  return (
    <Link
      prefetch={linkPrefetch()}
      to={href}
      onClick={() => analytics.homeCourseClicked({ course, started, surface })}
      className={cn(
        TILE.frame,
        "raised lip-tile hover:border-ink/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush",
        className,
      )}
    >
      <span className={TILE.picture}>
        <CourseCover
          course={course}
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </span>
      <span className={TILE.body}>
        <span className={TILE.title}>{title}</span>
        <span className={TILE.line}>{line}</span>
        {progress ? (
          <span className="mt-0.5 grid gap-1">
            <Progress
              value={(progress.done / Math.max(1, progress.total)) * 100}
              tone="green"
              showTicks={false}
              className="h-1.5"
            />
            <span className="text-[12.5px] font-semibold text-ink-3">
              {progress.done} of {progress.total} {progress.unit}
            </span>
          </span>
        ) : null}
        <span className="mt-1 inline-flex items-center gap-1.5 text-[14.5px] font-bold text-ink underline decoration-rush decoration-2 underline-offset-4 group-hover:text-rush">
          {action}
          <Icon icon={ArrowRightIcon} size={15} className="dr-arrow" />
        </span>
      </span>
    </Link>
  );
}
