/**
 * Home on a first visit, with theory on (owner, 2026-12-01): the three
 * courses side by side, each with a picture, a line and its Start button:
 * driving theory, the Model Town Board and the road signs. Nothing else is
 * asked of anyone.
 */
import { Link } from "react-router";

import { BoardThumb } from "~/components/board/board-thumb";
import { useCourseStart } from "~/components/board/use-course-start";
import { Icon } from "~/components/brand/icon";
import { PlayIcon } from "~/components/brand/icons";
import { SignArt } from "~/components/lesson/kit/sign-art";
import { Button } from "~/components/ui/button";
import { THEORY_COURSE, theoryLessons } from "~/content/theory/course";
import { lessonPath } from "~/content/theory/course";
import { freeLabel } from "~/lib/board/free-copy";
import { stagger } from "~/lib/motion";
import { SIGN_COUNT, SIGN_GAMES } from "~/lib/road-signs";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

export function HomeCourses() {
  const board = useCourseStart();
  const first = theoryLessons()[0];
  const theoryHref = first
    ? lessonPath(first.chapter, first.lesson)
    : "/theory";
  const signsHref = trainerHref(SIGN_GAMES[0]?.to ?? "/road-signs", {
    go: true,
  });

  return (
    <section className="mx-auto w-full max-w-5xl px-5 pt-5 pb-10 sm:px-9">
      <header className="grid gap-2">
        <p className="dr-rise m-0 font-sans text-[10.5px] font-semibold tracking-wider text-ink-3 uppercase">
          For your NTSA test · {freeLabel()}, no account needed
        </p>
        <h1
          style={stagger(1)}
          className="dr-rise m-0 font-display text-[clamp(26px,6.4vw,52px)] leading-[0.95] font-semibold tracking-tighter text-ink"
        >
          Pass your driving test.{" "}
          <span className="text-rush">Pick a course.</span>
        </h1>
      </header>
      <div
        style={stagger(2)}
        className="dr-rise mt-5 grid gap-4 md:grid-cols-3"
      >
        <CourseCard
          title={THEORY_COURSE.title}
          line="Short lessons, one step at a time, on what the NTSA test asks."
          cta="Start lesson 1"
          href={theoryHref}
          picture={
            <span className="flex h-full items-center justify-center gap-3 bg-[#3a3d44]">
              <SignArt slug="stop" size="md" />
              <SignArt slug="give-way" size="md" />
            </span>
          }
        />
        <CourseCard
          title="Model Town Board"
          line="Drive the board the examiner sets: lanes, the roundabout, routes and parking."
          cta={board.label}
          href={board.href}
          picture={<BoardThumb priority className="h-full w-full" />}
        />
        <CourseCard
          title="Road signs"
          line={`${SIGN_COUNT} Kenyan road signs, learnt ${ROUND_SIZE} at a time.`}
          cta={`Start ${ROUND_SIZE} signs`}
          href={signsHref}
          picture={
            <span className="flex h-full items-center justify-center gap-2 bg-paper-2">
              <SignArt slug="no-entry" size="sm" />
              <SignArt slug="roundabout-ahead" size="sm" />
              <SignArt slug="speed-limit" size="sm" />
            </span>
          }
        />
      </div>
    </section>
  );
}

function CourseCard({
  title,
  line,
  cta,
  href,
  picture,
}: {
  title: string;
  line: string;
  cta: string;
  href: string;
  picture: React.ReactNode;
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-soft border border-ink/25 bg-surface">
      <Link
        prefetch={linkPrefetch()}
        to={href}
        tabIndex={-1}
        aria-hidden
        className="block aspect-[16/9] overflow-hidden"
      >
        {picture}
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <h2 className="m-0 font-display text-[22px] leading-tight font-semibold text-ink">
          {title}
        </h2>
        <p className="m-0 flex-1 text-[14.5px] leading-snug text-ink-2">
          {line}
        </p>
        <Button asChild variant="rush" size="lg">
          <Link prefetch={linkPrefetch()} to={href}>
            <Icon icon={PlayIcon} size={18} />
            {cta}
          </Link>
        </Button>
      </div>
    </article>
  );
}
