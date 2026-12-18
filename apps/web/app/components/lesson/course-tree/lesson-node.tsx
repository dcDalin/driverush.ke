/**
 * A stop on the path view (Gonasi's "Path"): a lesson is its glyph's round
 * face (`glyph-face.tsx`: the lesson's own picture in its chapter's colour,
 * a tick when done, a wobbling Play when next, greyed with a lock when it
 * needs a pass). The road test is a wider node holding the chapter's plate.
 * Its name sits under it.
 *
 * It stands on a lip of its own colour and sinks when pressed, as every
 * tappable tile does (`raised`, owner 2026-12-02). A pointer resting on it
 * shows a card with its status; a tap opens it at once, as on Gonasi.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@workspace/ui/components/ui/hover-card";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { ChapterPlate } from "~/components/lesson/chapter-plate";
import { chapterHue } from "~/components/lesson/lesson-glyphs";
import { FreeBadge, PassBadge } from "~/components/pass/pass-badge";
import type { Stop } from "~/lib/lesson/course-progress";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import { GlyphFace } from "./glyph-face";
import { CornerBadge, Stars } from "./stop-parts";
import { keepWhole, useStop } from "./use-stop";

/** A node's column and its name, shared with the tree's skeleton. */
export const NODE = {
  frame: "flex w-36 flex-col items-center gap-2",
  label:
    "line-clamp-2 text-center text-[13.5px] leading-tight font-semibold text-balance transition-colors",
};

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
          className={cn(
            NODE.frame,
            "group rounded-soft outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink",
          )}
          {...s.warmProps}
        >
          {stop.kind === "road_test" ? (
            <span
              className={cn(
                "course-node relative grid h-16 w-24 raised place-items-center rounded-[22px] border-2 transition-transform duration-300 ease-out group-hover:scale-[1.04]",
                s.walled
                  ? "border-kenya-gold/60 bg-surface text-kenya-gold lip-paper"
                  : s.next
                    ? "course-next border-rush bg-rush text-primary-foreground lip-rush"
                    : s.done
                      ? "border-state-done/40 bg-state-done-soft text-state-done lip-green"
                      : "border-line bg-surface text-ink-2 lip-tile",
              )}
            >
              <ChapterPlate
                n={stop.chapter.n}
                size="sm"
                dim={!s.done}
                className={cn(
                  !s.done && s.next && "border-paper/70 text-paper",
                )}
              />
              <CornerBadge
                done={s.done}
                next={s.next}
                className="-top-2 -right-2"
              />
            </span>
          ) : (
            <GlyphFace
              lessonId={stop.lesson.id}
              hue={chapterHue(stop.chapter.id)}
              state={s.done ? "done" : s.next ? "next" : "todo"}
              locked={s.walled}
            >
              {!s.done && stop.percent > 0 ? (
                <PartRing percent={stop.percent} />
              ) : null}
            </GlyphFace>
          )}
          <span
            className={cn(
              NODE.label,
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
