/**
 * The theory course's chapters and lessons, Gonasi's way (owner,
 * 2026-12-02, replacing the drawn road): every chapter open under a serif
 * header that sticks while its lessons scroll, the chapter being played
 * marked with a pulsing Play. Two views, kept in the address
 * (`?view=columns`):
 * - Path (the default): round nodes in a gentle zig-zag (`lesson-node.tsx`);
 * - Columns: a card per stop (`lesson-card.tsx`).
 *
 * Coming back from a lesson or road test (`?chapter=<id>`, Gonasi's
 * "Previous/Next chapter" landing) the page scrolls to that chapter and
 * nudges its header; a chapter whose lessons are now all done throws its
 * confetti once. A learner who has begun lands on their next stop.
 *
 * `compact` (home) draws only the chapter being played, as a path.
 */
import "./course-tree.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import {
  GridIcon,
  PlayIcon,
  RoadIcon,
} from "@workspace/ui/components/icons/icons";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { useSearchParams } from "react-router";

import { LottieMoment } from "~/components/lesson/lottie-moment";
import type { TheoryChapter } from "~/content/theory/course";
import type { Stop } from "~/lib/lesson/course-progress";
import {
  chapterCelebrated,
  type ChapterGroup,
  chapterGroups,
  markChapterCelebrated,
  pathOffset,
} from "~/lib/lesson/course-tree";
import { useTheoryStore } from "~/lib/lesson/theory-store";
import { playSfx } from "~/lib/sounds";
import { useTabParam } from "~/lib/ui/use-tab-param";

import { LessonCard } from "./lesson-card";
import { LessonNode, NODE } from "./lesson-node";
import { keepWhole } from "./use-stop";

const VIEWS = ["path", "columns"] as const;

export function CourseTree({
  chapters,
  stops,
  ready,
  compact = false,
  arrive = true,
}: {
  chapters: readonly TheoryChapter[];
  stops: readonly Stop[];
  /** The learner's progress has been read (the first render has none). */
  ready: boolean;
  compact?: boolean;
  /**
   * Scroll to the learner's place when the page opens (the course page).
   * Off where the tree is one part of a longer page (the course map).
   */
  arrive?: boolean;
}) {
  const [view, setView] = useTabParam(VIEWS, "path", "view");
  const groups = React.useMemo(
    () => chapterGroups(chapters, stops),
    [chapters, stops],
  );
  const shown = compact ? groups.filter((g) => g.current).slice(0, 1) : groups;
  const drawn = shown.length > 0 ? shown : groups.slice(-1);
  const arrival = useArrival(groups, ready && !compact && arrive);

  return (
    <div className={cn("course-tree", !compact && arrive && "pb-[40vh]")}>
      {compact ? null : (
        <div className={TREE.top}>
          <p className={TREE.topLine}>
            {view === "path" ? "The course as a path" : "The course as cards"}
          </p>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={view}
            onValueChange={(value) => {
              if (value) setView(value);
            }}
            aria-label="Show the course as"
          >
            <ToggleGroupItem value="path" className="gap-1.5 px-3">
              <Icon icon={RoadIcon} size={15} />
              Path
            </ToggleGroupItem>
            <ToggleGroupItem value="columns" className="gap-1.5 px-3">
              <Icon icon={GridIcon} size={15} />
              Columns
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      )}

      {arrival.party ? (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
          <LottieMoment
            key={arrival.party}
            name="chapter"
            className="aspect-square w-[min(100vw,30rem)]"
          />
        </div>
      ) : null}

      {drawn.map((group) => (
        <section
          key={group.chapter.id}
          id={`chapter-${group.chapter.id}`}
          aria-labelledby={`chapter-${group.chapter.id}-title`}
          className={TREE.section}
        >
          <ChapterHeader
            group={group}
            sticky={!compact}
            nudge={arrival.nudged === group.chapter.id}
          />
          {view === "columns" && !compact ? (
            <ol className="m-0 mt-5 grid list-none gap-4 p-0 sm:grid-cols-2">
              {group.stops.map((stop, i) => (
                <li key={stopKey(stop)} className="scroll-mt-40">
                  <LessonCard stop={stop} n={i + 1} />
                </li>
              ))}
            </ol>
          ) : (
            <ol className={TREE.path}>
              {group.stops.map((stop, i) => (
                <li
                  key={stopKey(stop)}
                  className="course-row scroll-mt-40"
                  style={
                    {
                      "--swing": String(pathOffset(i)),
                      animationDelay: `${Math.min(i, 8) * 60}ms`,
                    } as React.CSSProperties
                  }
                >
                  <LessonNode stop={stop} n={i + 1} />
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}

      {compact || !arrive ? null : (
        <p className="m-0 mt-10 text-center text-[14px] text-ink-3">
          More chapters are on the way.
        </p>
      )}
    </div>
  );
}

/** The tree's frames, shared with its skeleton (`CourseTreeSkeleton`). */
const TREE = {
  top: "mb-8 flex items-center justify-between gap-3",
  topLine: "m-0 text-[14px] font-semibold text-ink-3",
  section: "mb-14 scroll-mt-20 last:mb-0",
  header: "z-10 py-3 text-center",
  sticky:
    "sticky top-[calc(4rem+env(safe-area-inset-top))] bg-paper/90 backdrop-blur-sm",
  eyebrow:
    "m-0 font-sans text-[12px] font-semibold tracking-wider text-ink-3 uppercase",
  title:
    "m-0 line-clamp-1 font-headline text-[clamp(28px,4.4vw,36px)] leading-[1.1] font-normal tracking-tight text-ink",
  path: "m-0 mt-2 grid list-none justify-items-center gap-6 px-2 py-8",
};

function stopKey(stop: Stop): string {
  return stop.kind === "lesson" ? stop.lesson.id : `test-${stop.chapter.id}`;
}

function ChapterHeader({
  group,
  sticky,
  nudge,
}: {
  group: ChapterGroup;
  sticky: boolean;
  nudge: boolean;
}) {
  const { chapter, done, total, current, complete, percent } = group;
  return (
    <header className={cn(TREE.header, sticky && TREE.sticky)}>
      <p className={TREE.eyebrow}>
        Chapter {chapter.n}
        <span aria-hidden> · </span>
        {complete
          ? "All done"
          : `${done} of ${total} done${percent > 0 ? ` · ${percent}%` : ""}`}
      </p>
      <div className="mt-1 flex items-center justify-center gap-2">
        {current ? (
          <Icon
            icon={PlayIcon}
            size={16}
            className="course-pulse shrink-0 text-rush"
          />
        ) : null}
        <h2
          id={`chapter-${chapter.id}-title`}
          className={cn(TREE.title, nudge && "course-nudge")}
        >
          {chapter.title}
        </h2>
      </div>
    </header>
  );
}

/**
 * Where the page opens: at `?chapter` (coming back from a lesson), else at
 * the next stop for a learner who has begun. Once, when progress is read.
 */
function useArrival(groups: readonly ChapterGroup[], ready: boolean) {
  const [params, setParams] = useSearchParams();
  const asked = params.get("chapter");
  const sound = useTheoryStore((s) => s.sound);
  const [nudged, setNudged] = React.useState<string | null>(null);
  const [party, setParty] = React.useState(0);
  const done = React.useRef(false);

  React.useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    const behavior: ScrollBehavior = smooth ? "smooth" : "auto";
    const group = asked
      ? groups.find((g) => g.chapter.id === asked)
      : undefined;
    if (group) {
      document
        .getElementById(`chapter-${group.chapter.id}`)
        ?.scrollIntoView({ behavior, block: "start" });
      setNudged(group.chapter.id);
      if (group.complete && !chapterCelebrated(group.chapter.id)) {
        markChapterCelebrated(group.chapter.id);
        setParty((n) => n + 1);
        if (sound) playSfx("complete");
      }
      // Said once: a reload or a shared link opens the page as usual.
      setParams(
        (before) => {
          const after = new URLSearchParams(before);
          after.delete("chapter");
          return after;
        },
        { replace: true, preventScrollReset: true },
      );
      return;
    }
    const begun = groups.some((g) => g.done > 0);
    if (!begun) return;
    document
      .querySelector<HTMLElement>('.course-tree [aria-current="step"]')
      ?.scrollIntoView({ behavior, block: "center" });
  }, [ready, asked, groups, setParams, sound]);

  React.useEffect(() => {
    if (!party) return;
    const timer = window.setTimeout(() => setParty(0), 3200);
    return () => window.clearTimeout(timer);
  }, [party]);

  return { nudged, party };
}

/**
 * The tree before the learner's progress is in (owner, 2026-12-05: nothing
 * may shift as it loads): the same frames, with what code knows drawn for
 * real (each chapter's number and name, each stop's name, the path's
 * zig-zag) and only what progress decides as a skeleton (how far each
 * chapter is, the glyphs, the view switch). Stars under a done lesson and
 * the pass badge on a locked one are left out: they come with progress.
 */
export function CourseTreeSkeleton({
  chapters,
}: {
  chapters: readonly TheoryChapter[];
}) {
  return (
    <div aria-hidden className="course-tree">
      <div className={TREE.top}>
        <p className={TREE.topLine}>The course as a path</p>
        <Skeleton className="h-9 w-[186px] rounded-xl" />
      </div>
      {chapters.map((chapter) => (
        <section key={chapter.id} className={TREE.section}>
          <header className={cn(TREE.header, TREE.sticky)}>
            {/* A div: the skeleton inside is a div, which a p cannot hold. */}
            <div
              className={cn(
                TREE.eyebrow,
                "flex h-[18px] items-center justify-center gap-1.5",
              )}
            >
              Chapter {chapter.n}
              <span> · </span>
              <Skeleton className="h-2.5 w-16 rounded-full" />
            </div>
            <div className="mt-1 flex items-center justify-center gap-2">
              <h2 className={TREE.title}>{chapter.title}</h2>
            </div>
          </header>
          <ol className={TREE.path}>
            {[...chapter.lessons.map((l) => l.title), null].map((title, i) => (
              <li
                key={title ?? "road-test"}
                className="course-row"
                style={
                  { "--swing": String(pathOffset(i)) } as React.CSSProperties
                }
              >
                <span className={NODE.frame}>
                  <Skeleton
                    className={cn(
                      "h-16",
                      title === null
                        ? "w-24 rounded-[22px]"
                        : "w-16 rounded-full",
                    )}
                  />
                  <span className={cn(NODE.label, "text-ink-2")}>
                    {title === null ? "Road test" : keepWhole(title)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
