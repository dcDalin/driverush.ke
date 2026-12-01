/**
 * `/theory`: the driving theory course, chapter by chapter, each lesson with
 * its stars. Behind `VITE_THEORY` while the course is built; the full path
 * (road tests, review, rings) is the site overhaul's job, this is the list.
 */
import * as React from "react";
import { data, Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ChevronRightIcon, LockIcon, StarIcon } from "~/components/brand/icons";
import { SiteNav } from "~/components/brand/site-nav";
import { Item, ItemContent, ItemTitle } from "~/components/ui/item";
import { lessonPath, THEORY_COURSE } from "~/content/theory/course";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { lessonFree, useLessonWall } from "~/lib/lesson/theory-paywall";
import { useTheoryStore } from "~/lib/lesson/theory-store";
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
