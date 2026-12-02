/**
 * A stop on the columns view (Gonasi's "Columns"): a card with a band of
 * the stop's state along its top, the lesson's icon tilted at its left,
 * its name, and its status and kind as badges at its foot. A tick or a
 * wobbling Play in its corner, as on the path.
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { BookIcon, LockIcon } from "~/components/brand/icons";
import { ChapterPlate } from "~/components/lesson/chapter-plate";
import { Badge } from "~/components/ui/badge";
import { Progress } from "~/components/ui/progress";
import type { Stop } from "~/lib/lesson/course-progress";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

import { CornerBadge, Stars } from "./stop-parts";
import { keepWhole, useStop } from "./use-stop";

export function LessonCard({ stop, n }: { stop: Stop; n: number }) {
  const s = useStop(stop);
  const test = stop.kind === "road_test";

  return (
    <Link
      prefetch={linkPrefetch()}
      to={stop.href}
      aria-label={s.label}
      aria-current={s.next ? "step" : undefined}
      data-state={s.done ? "done" : s.next ? "next" : "todo"}
      data-stop={test ? "road-test" : stop.lesson.id}
      className={cn(
        "group relative grid gap-3 rounded-soft border border-t-4 border-line bg-surface p-4 transition-colors duration-300 outline-none hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
        s.walled
          ? "border-t-state-locked/40"
          : s.next
            ? "border-t-rush"
            : s.done
              ? "border-t-state-done"
              : "border-t-state-todo",
      )}
      {...s.warmProps}
    >
      <div className="flex items-center gap-3.5">
        {test ? (
          <ChapterPlate n={stop.chapter.n} size="sm" dim={!s.done} />
        ) : (
          <span
            className={cn(
              "shrink-0 rotate-[30deg] transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:rotate-0",
              s.walled
                ? "text-state-locked"
                : s.next
                  ? "text-rush"
                  : s.done
                    ? "text-state-done"
                    : "text-ink-3",
            )}
          >
            <Icon icon={s.walled ? LockIcon : BookIcon} size={28} />
          </span>
        )}
        <div className="grid min-w-0 gap-0.5">
          <p className="m-0 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">
            {test ? "Road test" : `Lesson ${n}`}
          </p>
          <h3 className="m-0 text-[16px] leading-snug font-semibold text-ink">
            {test ? stop.chapter.title : keepWhole(s.title)}
          </h3>
        </div>
      </div>
      {stop.kind === "lesson" && !s.done && stop.percent > 0 ? (
        <div className="flex items-center gap-2.5">
          <Progress
            value={stop.percent}
            tone="green"
            showTicks={false}
            className="h-1.5 flex-1"
            aria-label={`${stop.percent}% played`}
          />
          <span className="text-[12px] font-semibold text-ink-2 tabular-nums">
            {stop.percent}%
          </span>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {stop.kind === "lesson" ? (
          <Stars stars={stop.stars} className="mr-auto" />
        ) : null}
        <Badge
          variant={s.next ? "rush" : "outline"}
          className="transition-colors group-hover:border-ink/30"
        >
          {s.next ? s.action : s.status}
        </Badge>
        <Badge
          variant="outline"
          className="transition-colors group-hover:border-ink/30"
        >
          {test ? "Road test" : "Lesson"}
        </Badge>
      </div>
      <CornerBadge done={s.done} next={s.next} className="-top-3 -right-2" />
    </Link>
  );
}
