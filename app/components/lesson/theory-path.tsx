/**
 * The theory course as a road (`reports/Learning and game design.md`
 * section 7): each chapter a stretch with its sign, its lessons as stops
 * winding along it, and its road test at the end, where the chapter's plate
 * is earned. The next stop is raised and says Start or Continue; done stops
 * show their stars; a stop that needs a pass shows a lock.
 *
 * `compact` shows only the chapter the learner is in (home); the course
 * page shows them all.
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  CheckIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
} from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import type { TheoryChapter } from "~/content/theory/course";
import type { Stop } from "~/lib/lesson/course-progress";
import {
  FREE_CHAPTERS,
  lessonFree,
  useLessonWall,
} from "~/lib/lesson/theory-paywall";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

import { ChapterPlate } from "./chapter-plate";

/** The road's width in the drawing; stops sit on it, winding side to side. */
const WIDTH = 320;
const STEP = 150;
const SWAY = [0, 60, 80, 60, 0, -60, -80, -60];

export function TheoryPath({
  chapters,
  stops,
  compact = false,
}: {
  chapters: readonly TheoryChapter[];
  stops: readonly Stop[];
  compact?: boolean;
}) {
  const next = stops.find((s) => s.state === "next");
  const shown = compact
    ? chapters.filter((c) => c.id === (next?.chapter.id ?? chapters.at(-1)?.id))
    : chapters;
  return (
    <div className="flex flex-col gap-8">
      {shown.map((chapter) => (
        <ChapterRoad
          key={chapter.id}
          chapter={chapter}
          stops={stops.filter((s) => s.chapter.id === chapter.id)}
        />
      ))}
    </div>
  );
}

function ChapterRoad({
  chapter,
  stops,
}: {
  chapter: TheoryChapter;
  stops: Stop[];
}) {
  const points = stops.map((_, i) => ({
    x: WIDTH / 2 + (SWAY[i % SWAY.length] ?? 0),
    y: 80 + i * STEP,
  }));
  const height = 80 + (stops.length - 1) * STEP + 90;
  const road = points
    .map((p, i) => {
      if (i === 0) return `M ${p.x} 0 L ${p.x} ${p.y}`;
      const prev = points[i - 1]!;
      const mid = (prev.y + p.y) / 2;
      return `C ${prev.x} ${mid}, ${p.x} ${mid}, ${p.x} ${p.y}`;
    })
    .join(" ");

  return (
    <section
      aria-labelledby={`road-${chapter.id}`}
      className="flex flex-col items-center"
    >
      {/* The chapter's sign, as a green direction sign. */}
      <h2
        id={`road-${chapter.id}`}
        className="m-0 flex items-center gap-2 rounded-soft border-2 border-white/70 bg-kenya-green px-4 py-2 text-[15px] font-bold text-kenya-green-foreground shadow-xs"
      >
        <span className="opacity-80">Chapter {chapter.n}</span>
        <span>{chapter.title}</span>
      </h2>
      <div className="relative mt-2 w-full max-w-[320px]" style={{ height }}>
        <svg
          aria-hidden
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="none"
        >
          <path
            d={road}
            fill="none"
            className="stroke-ink/10"
            strokeWidth={34}
            strokeLinecap="round"
          />
          <path
            d={road}
            fill="none"
            className="stroke-line"
            strokeWidth={2}
            strokeDasharray="10 12"
          />
        </svg>
        <ol className="m-0 list-none p-0">
          {stops.map((stop, i) => (
            <li
              key={stop.href}
              // The stop's middle sits on the road; its label hangs below.
              className="absolute flex w-36 -translate-x-1/2 -translate-y-9 flex-col items-center gap-1.5"
              style={{
                left: `${(points[i]!.x / WIDTH) * 100}%`,
                top: points[i]!.y,
              }}
            >
              <StopNode stop={stop} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function StopNode({ stop }: { stop: Stop }) {
  const free =
    stop.kind === "lesson"
      ? lessonFree(stop.chapter, stop.lesson)
      : stop.chapter.n <= FREE_CHAPTERS;
  const walled = useLessonWall(free);
  const next = stop.state === "next";
  const title = stop.kind === "lesson" ? stop.lesson.title : "Road test";

  return (
    <>
      {next ? (
        <span className="dr-pop absolute bottom-full mb-2 rounded-soft bg-ink px-2.5 py-1 text-[12px] font-bold tracking-wide text-paper uppercase shadow-xs">
          {stop.kind === "lesson" && stop.inProgress ? "Continue" : "Start"}
        </span>
      ) : null}
      {stop.kind === "road_test" ? (
        <Link
          prefetch={linkPrefetch()}
          to={stop.href}
          aria-label={`Road test: ${stop.chapter.title}${stop.state === "done" ? ", passed" : ""}`}
          className={cn(
            "rounded-[10px] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rush",
            next && "ring-4 ring-state-now/40 motion-safe:animate-pulse",
          )}
        >
          <ChapterPlate n={stop.chapter.n} dim={stop.state !== "done"} />
        </Link>
      ) : (
        <Button
          asChild
          variant={stop.state === "done" ? "green" : next ? "rush" : "paper"}
          className={cn(
            "size-16 rounded-full! border-4 p-0 shadow-xs",
            stop.state === "done" && "border-kenya-green/40",
            next && "size-[4.5rem] border-rush/30 ring-4 ring-rush/20",
            stop.state === "todo" && "border-line",
          )}
        >
          <Link
            prefetch={linkPrefetch()}
            to={stop.href}
            aria-label={`${title}${stop.state === "done" ? ", done" : ""}${walled ? ", needs a pass" : ""}`}
          >
            <Icon
              icon={
                walled ? LockIcon : stop.state === "done" ? CheckIcon : PlayIcon
              }
              size={next ? 28 : 24}
            />
          </Link>
        </Button>
      )}
      <span className="max-w-36 text-center text-[13px] leading-tight font-semibold text-ink">
        {title}
      </span>
      {stop.kind === "lesson" && stop.stars > 0 ? (
        <span
          className="flex gap-0.5 text-kenya-gold"
          aria-label={`${stop.stars} of 3 stars`}
        >
          {[1, 2, 3].map((n) => (
            <Icon
              key={n}
              icon={StarIcon}
              size={12}
              className={n <= stop.stars ? "" : "opacity-25"}
            />
          ))}
        </span>
      ) : stop.kind === "road_test" &&
        stop.best !== null &&
        stop.state !== "done" ? (
        <span className="text-[12px] text-ink-3">Best {stop.best}%</span>
      ) : null}
    </>
  );
}
