/**
 * A stop on the path view (Gonasi's "Path"): a round node with the lesson's
 * icon tilted, straightening under the pointer; a tick on a done one, a
 * wobbling Play on the next one, a lock on one that needs a pass. The road
 * test is a wider node holding the chapter's plate. Its name sits under it.
 *
 * It stands on a lip of its own colour and sinks when pressed, as every
 * tappable tile does (`raised`, owner 2026-12-02). A pointer resting on it
 * shows a card with its status; a tap opens it at once, as on Gonasi.
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { LockIcon } from "~/components/brand/icons";
import { ChapterPlate } from "~/components/lesson/chapter-plate";
import { lessonIcon } from "~/components/lesson/lesson-icons";
import { FreeBadge, PassBadge } from "~/components/pass/pass-badge";
import { Badge } from "~/components/ui/badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "~/components/ui/hover-card";
import type { Stop } from "~/lib/lesson/course-progress";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

import { CornerBadge, Stars } from "./stop-parts";
import { keepWhole, useStop } from "./use-stop";

export function LessonNode({ stop, n }: { stop: Stop; n: number }) {
  const s = useStop(stop);
  const test = stop.kind === "road_test";

  return (
    <HoverCard openDelay={250} closeDelay={80}>
      <HoverCardTrigger asChild>
        <Link
          prefetch={linkPrefetch()}
          to={stop.href}
          aria-label={s.label}
          aria-current={s.next ? "step" : undefined}
          data-state={s.done ? "done" : s.next ? "next" : "todo"}
          data-stop={test ? "road-test" : stop.lesson.id}
          className="group flex w-36 flex-col items-center gap-2 rounded-soft outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
          {...s.warmProps}
        >
          <span
            className={cn(
              "course-node relative grid raised place-items-center rounded-full border-2 transition-transform duration-300 ease-out group-hover:scale-[1.04]",
              test ? "h-16 w-24 rounded-[22px]" : "size-16",
              s.walled
                ? "border-kenya-gold/60 bg-surface text-kenya-gold lip-paper"
                : s.next
                  ? "border-rush bg-rush text-primary-foreground lip-rush"
                  : s.done
                    ? "border-state-done/40 bg-state-done-soft text-state-done lip-green"
                    : "border-line bg-surface text-ink-2 lip-tile",
              s.next && "course-next",
            )}
          >
            {test ? (
              <ChapterPlate
                n={stop.chapter.n}
                size="sm"
                dim={!s.done}
                className={cn(
                  !s.done && s.next && "border-paper/70 text-paper",
                )}
              />
            ) : (
              <span className="rotate-[30deg] transition-transform duration-300 ease-out group-hover:rotate-0 group-focus-visible:rotate-0">
                <Icon
                  icon={s.walled ? LockIcon : lessonIcon(stop.lesson.id)}
                  size={28}
                />
              </span>
            )}
            {stop.kind === "lesson" && !s.done && stop.percent > 0 ? (
              <PartRing percent={stop.percent} />
            ) : null}
            <CornerBadge
              done={s.done}
              next={s.next}
              className={test ? "-top-2 -right-2" : "-top-1.5 -right-1.5"}
            />
          </span>
          <span
            className={cn(
              "line-clamp-2 text-center text-[13.5px] leading-tight font-semibold text-balance transition-colors",
              s.done || s.next ? "text-ink" : "text-ink-2 group-hover:text-ink",
            )}
          >
            {test ? `Road test` : keepWhole(s.title)}
          </span>
          {stop.kind === "lesson" ? (
            <Stars stars={stop.stars} size={13} className="-mt-1" />
          ) : null}
          {s.walled ? (
            <PassBadge decorative className="-mt-1" />
          ) : s.markFree && !s.done ? (
            <FreeBadge decorative className="-mt-1" />
          ) : null}
        </Link>
      </HoverCardTrigger>
      <HoverCardContent side="right" className="grid w-64 gap-2 rounded-2xl">
        <p className="m-0 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
          Chapter {stop.chapter.n}
          {test ? " · Road test" : ` · Lesson ${n}`}
        </p>
        <p className="m-0 font-display text-[18px] leading-tight font-semibold text-ink">
          {test ? `Road test: ${stop.chapter.title}` : keepWhole(s.title)}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {s.walled ? (
            <PassBadge />
          ) : (
            <Badge variant={s.done ? "green" : s.next ? "rush" : "outline"}>
              {s.status}
            </Badge>
          )}
          {stop.kind === "lesson" && !s.done && stop.percent > 0 ? (
            <Badge variant="outline">{stop.percent}%</Badge>
          ) : null}
          <Badge variant="outline">{test ? "Road test" : "Lesson"}</Badge>
        </div>
        {test && !s.done ? (
          <p className="m-0 text-[13px] leading-snug text-ink-2">
            10 questions from the chapter. 8 right first time earns the plate.
          </p>
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}

/**
 * A lesson part played: a ring round its node, filled to its share (the
 * weight of its blocks answered), as Gonasi's course ring.
 */
function PartRing({ percent }: { percent: number }) {
  const r = 35;
  const around = 2 * Math.PI * r;
  return (
    <svg
      viewBox="0 0 76 76"
      aria-hidden
      className="pointer-events-none absolute -inset-1.5 size-[calc(100%+0.75rem)] -rotate-90"
    >
      <circle
        cx={38}
        cy={38}
        r={r}
        fill="none"
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={`${((percent / 100) * around).toFixed(1)} ${around.toFixed(1)}`}
        className="stroke-state-done"
      />
    </svg>
  );
}
