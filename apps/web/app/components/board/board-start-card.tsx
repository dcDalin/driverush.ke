/**
 * The way into the trainer from a board guide: the board course's picture
 * and one button, which opens the learner's next level of the course. A
 * raised card in the clean look (owner, 2026-12-03): the whole card is the
 * link, its pill only looks like a button. It sits at the top of the
 * guides, so its picture is fetched first (their largest paint).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlayIcon } from "@workspace/ui/components/icons/icons";
import { Link } from "react-router";

import { CourseLabel } from "~/components/board/course-label";
import { useCourseStart } from "~/components/board/use-course-start";
import { CoursePicture } from "~/components/course/course-start";
import { freeLabel } from "~/lib/board/free-copy";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

export function BoardStartCard() {
  const start = useCourseStart();
  return (
    <Link
      prefetch={linkPrefetch()}
      to={start.href}
      className="group grid raised gap-4 rounded-3xl border border-line bg-surface p-4 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rush sm:grid-cols-[minmax(0,1fr)_minmax(0,240px)] sm:items-center sm:p-5"
    >
      <span className="grid content-center gap-2">
        <span className="font-display text-[clamp(19px,3vw,22px)] leading-tight font-semibold tracking-tight text-ink">
          Practise it on the board
        </span>
        <span className="text-[14.5px] leading-snug text-ink-3">
          Learn the Model Town Board level by level, then drive it and get told
          which rule you broke. {freeLabel()}, with a free account.
        </span>
        {/* Looks like the house rush pill; the whole card is the link. */}
        <span className="mt-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-rush px-5 text-[14.5px] font-semibold text-primary-foreground">
          <Icon icon={PlayIcon} size={16} />
          <CourseLabel
            label={start.label}
            ready={start.ready}
            started={start.done > 0}
          />
        </span>
      </span>
      <CoursePicture
        course="board"
        priority
        className="order-first rounded-2xl border border-line sm:order-none sm:aspect-[16/10]"
      />
    </Link>
  );
}
