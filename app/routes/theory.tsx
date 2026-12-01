/**
 * `/theory`: the driving theory course, chapter by chapter, each lesson with
 * its stars. Behind `VITE_THEORY` while the course is built; the full path
 * (road tests, review, rings) is the site overhaul's job, this is the list.
 */
import * as React from "react";
import { data, Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  ChevronRightIcon,
  LockIcon,
  RefreshIcon,
  StarIcon,
  WarningIcon,
} from "~/components/brand/icons";
import { SiteNav } from "~/components/brand/site-nav";
import { ChapterPlate } from "~/components/lesson/chapter-plate";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "~/components/ui/item";
import {
  lessonPath,
  MISTAKES_PATH,
  REVIEW_PATH,
  roadTestPath,
  THEORY_COURSE,
  type TheoryChapter,
} from "~/content/theory/course";
import { REVIEW_MIN, reviewCounts, ROAD_TEST_PASS } from "~/lib/lesson/review";
import { REVIEW_BLOCKS } from "~/lib/lesson/review-blocks.gen";
import { theoryOn } from "~/lib/lesson/theory-flag";
import {
  FREE_CHAPTERS,
  lessonFree,
  useLessonWall,
} from "~/lib/lesson/theory-paywall";
import { type RoadTest, useTheoryStore } from "~/lib/lesson/theory-store";
import { cn } from "~/lib/utils";

import type { Route } from "./+types/theory";

export function loader() {
  if (!theoryOn()) throw data("Not found", { status: 404 });
  return null;
}

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Driving theory · DriveRush" },
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function TheoryPage() {
  const lessons = useTheoryStore((s) => s.lessons);
  const roadTests = useTheoryStore((s) => s.roadTests);
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  return (
    <>
      <SiteNav />
      <main className="mx-auto w-full max-w-2xl px-4 pt-8 pb-24 text-ink">
        <p className="m-0 text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          Course
        </p>
        <h1 className="m-0 mt-1 font-display text-[clamp(32px,6vw,44px)] leading-tight font-semibold">
          {THEORY_COURSE.title}
        </h1>
        <p className="m-0 mt-3 max-w-xl text-[17px] text-ink-2">
          Short lessons, one step at a time, on what the NTSA test asks. Based
          on the NTSA Learner Driver Handbook.
        </p>

        {mounted ? <PracticeCards /> : null}

        <div className="mt-10 flex flex-col gap-10">
          {THEORY_COURSE.chapters.map((chapter) => (
            <section key={chapter.id} aria-labelledby={`ch-${chapter.id}`}>
              <h2
                id={`ch-${chapter.id}`}
                className="m-0 font-display text-[22px] font-semibold"
              >
                <span className="text-ink-2">Chapter {chapter.n}</span>{" "}
                {chapter.title}
              </h2>
              <div className="mt-3 flex flex-col gap-2.5">
                {chapter.lessons.map((lesson, i) => {
                  const saved = mounted ? lessons[lesson.id] : undefined;
                  const stars = saved?.stars ?? 0;
                  return (
                    <Item key={lesson.id} asChild variant="outline">
                      <Link to={lessonPath(chapter, lesson)}>
                        <span
                          className={cn(
                            "grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-bold",
                            stars > 0
                              ? "bg-state-done text-state-done-foreground"
                              : "bg-state-todo text-ink-2",
                          )}
                        >
                          {i + 1}
                        </span>
                        <ItemContent>
                          <ItemTitle className="text-[17px]">
                            {lesson.title}
                          </ItemTitle>
                          {stars > 0 ? (
                            <span
                              className="flex gap-0.5 text-kenya-gold"
                              aria-label={`${stars} of 3 stars`}
                            >
                              {[1, 2, 3].map((n) => (
                                <Icon
                                  key={n}
                                  icon={StarIcon}
                                  size={14}
                                  className={n <= stars ? "" : "opacity-25"}
                                />
                              ))}
                            </span>
                          ) : null}
                        </ItemContent>
                        <LessonLock free={lessonFree(chapter, lesson)} />
                        <Icon icon={ChevronRightIcon} size={18} />
                      </Link>
                    </Item>
                  );
                })}
                <RoadTestRow
                  chapter={chapter}
                  record={mounted ? roadTests[chapter.id] : undefined}
                />
              </div>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}

/** A lock on a lesson that needs a pass, for this learner, now. */
function LessonLock({ free }: { free: boolean }) {
  const walled = useLessonWall(free);
  if (!walled) return null;
  return (
    <span className="text-ink-2" aria-label="Needs a pass">
      <Icon icon={LockIcon} size={16} />
    </span>
  );
}

/**
 * Review and Mistakes, one tap away (`review.ts`): how many questions are
 * due again, how many still to put right. Review waits until there are
 * enough questions met to make one.
 */
function PracticeCards() {
  const lessons = useTheoryStore((s) => s.lessons);
  const skills = useTheoryStore((s) => s.skills);
  const mistakes = useTheoryStore((s) => s.mistakes);
  const counts = React.useMemo(
    () =>
      reviewCounts(REVIEW_BLOCKS, { lessons, skills, mistakes }, Date.now()),
    [lessons, skills, mistakes],
  );
  if (counts.met < REVIEW_MIN && counts.mistakes === 0) return null;
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2">
      {counts.met >= REVIEW_MIN ? (
        <Item asChild variant="outline">
          <Link to={REVIEW_PATH}>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-state-now-soft text-state-now">
              <Icon icon={RefreshIcon} size={18} />
            </span>
            <ItemContent>
              <ItemTitle className="text-[17px]">Review</ItemTitle>
              <ItemDescription>
                {counts.due > 0
                  ? `${counts.due} ${counts.due === 1 ? "question is" : "questions are"} due again`
                  : "Three minutes on your weakest skills"}
              </ItemDescription>
            </ItemContent>
            <Icon icon={ChevronRightIcon} size={18} />
          </Link>
        </Item>
      ) : null}
      {counts.mistakes > 0 ? (
        <Item asChild variant="outline">
          <Link to={MISTAKES_PATH}>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft text-danger-strong">
              <Icon icon={WarningIcon} size={18} />
            </span>
            <ItemContent>
              <ItemTitle className="text-[17px]">Mistakes</ItemTitle>
              <ItemDescription>{counts.mistakes} to put right</ItemDescription>
            </ItemContent>
            <Icon icon={ChevronRightIcon} size={18} />
          </Link>
        </Item>
      ) : null}
    </div>
  );
}

/** The chapter's road test: its plate once passed, else its best so far. */
function RoadTestRow({
  chapter,
  record,
}: {
  chapter: TheoryChapter;
  record: RoadTest | undefined;
}) {
  const passed = Boolean(record?.passedAt);
  return (
    <Item asChild variant="outline" className="border-dashed">
      <Link to={roadTestPath(chapter)}>
        <ChapterPlate n={chapter.n} size="sm" dim={!passed} />
        <ItemContent>
          <ItemTitle className="text-[17px]">Road test</ItemTitle>
          <ItemDescription>
            {passed
              ? `Passed, best ${record?.best ?? 0}%`
              : record
                ? `Best ${record.best}% so far: ${Math.round(ROAD_TEST_PASS * 100)}% passes`
                : `The chapter's questions together: ${Math.round(ROAD_TEST_PASS * 100)}% right first time passes`}
          </ItemDescription>
        </ItemContent>
        <LessonLock free={chapter.n <= FREE_CHAPTERS} />
        <Icon icon={ChevronRightIcon} size={18} />
      </Link>
    </Item>
  );
}
