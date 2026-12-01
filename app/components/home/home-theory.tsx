/**
 * Home for a learner who has started theory (owner, 2026-12-01): the
 * greeting, Continue (the next stop on the path), how far they are, the
 * chapter they are in drawn as its road, and Review and Mistakes one tap
 * away. The whole course is a tap further, on the Theory page.
 */
import { Link } from "react-router";

import { SponsorCredit } from "~/components/board/sponsor-credit";
import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, PlayIcon } from "~/components/brand/icons";
import { TheoryRoad } from "~/components/lesson/road/theory-road";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { THEORY_COURSE, THEORY_PATH } from "~/content/theory/course";
import { useSession } from "~/lib/auth/session";
import { whoIs } from "~/lib/auth/who-is";
import { useVisitSponsor } from "~/lib/board/sponsor-visit";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

import { PracticeCards } from "../lesson/practice-cards";

export function HomeTheory() {
  const { ready, stops, next, done, total } = useTheoryProgress();
  const session = useSession();
  const sponsor = useVisitSponsor();
  const name =
    session.status === "signed-in" ? whoIs(session.user).firstName : null;
  const label = !next
    ? "Every lesson and road test is done"
    : next.kind === "road_test"
      ? `Road test: ${next.chapter.title}`
      : next.lesson.title;

  return (
    <section className="mx-auto w-full max-w-4xl px-5 pt-5 pb-10 sm:px-9">
      <header className="grid gap-1">
        <p className="m-0 font-sans text-[10.5px] font-semibold tracking-wider text-ink-3 uppercase">
          {THEORY_COURSE.title}
          {next ? ` · Chapter ${next.chapter.n}: ${next.chapter.title}` : ""}
        </p>
        <h1 className="m-0 font-display text-[clamp(24px,6vw,40px)] leading-none font-semibold tracking-tighter text-ink">
          {name ? `Welcome back, ${name}` : "Welcome back"}
        </h1>
      </header>

      <div className="mt-4 grid gap-4 rounded-soft border border-ink/25 bg-surface p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {next ? (
            <Button
              asChild
              variant="rush"
              size="lg"
              className="w-full sm:w-auto sm:min-w-64"
            >
              <Link prefetch={linkPrefetch()} to={next.href}>
                <Icon icon={PlayIcon} size={18} />
                {next.kind === "lesson" && next.inProgress
                  ? "Continue"
                  : "Start"}
                {": "}
                {label}
              </Link>
            </Button>
          ) : (
            <p className="m-0 text-[16px] font-semibold text-ink">{label}</p>
          )}
          <div className="min-w-40 flex-1">
            <p className="m-0 mb-1.5 text-[13px] font-semibold text-ink-2">
              {done} of {total} lessons done
            </p>
            <Progress
              value={(done / Math.max(1, total)) * 100}
              tone="green"
              showTicks={false}
              className="h-2"
            />
          </div>
        </div>
        <TheoryRoad
          chapters={THEORY_COURSE.chapters}
          stops={stops}
          ready={ready}
          compact
        />
        <SponsorCredit
          sponsor={sponsor}
          lead="Car by"
          place="path"
          className="justify-self-center text-ink-2"
        />
        <Button asChild variant="quiet-rush" className="justify-self-center">
          <Link prefetch={linkPrefetch()} to={THEORY_PATH}>
            The whole course
            <Icon icon={ArrowRightIcon} size={16} />
          </Link>
        </Button>
      </div>
      <PracticeCards />
    </section>
  );
}
