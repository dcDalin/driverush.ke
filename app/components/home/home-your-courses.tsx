/**
 * A returning learner's other courses, under their one Continue: the same
 * tiles as a first visit's (`course-tile.tsx`), now saying how far they
 * are in each. The course they are in the middle of is the page's main
 * card, above, so it is left out here.
 */
import { useCourseStart } from "~/components/board/use-course-start";
import { useTheoryStart } from "~/components/lesson/use-theory-start";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { masteredCount } from "~/lib/pelican-progress";
import { SIGN_COUNT, SIGN_GAMES, SIGN_IDS } from "~/lib/road-signs";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { useSignProgress } from "~/lib/use-sign-progress";

import { CourseTile } from "./course-tile";
import { HomeAccount } from "./home-account";

export function HomeYourCourses({
  without,
  account,
}: {
  /** The courses already on the page as its main cards. */
  without: readonly ("theory" | "board")[];
  /** Say what an account keeps (when no card above has). */
  account?: boolean;
}) {
  const theory = useTheoryStart();
  const board = useCourseStart();
  const signs = useSignProgress();
  // The better of the two trainers: they teach the same signs.
  const known = signs
    ? Math.max(
        masteredCount(signs.pelican, SIGN_IDS),
        masteredCount(signs["3d"], SIGN_IDS),
      )
    : 0;
  const showTheory = !without.includes("theory");
  const showBoard = !without.includes("board");
  const count = 1 + Number(showTheory) + Number(showBoard);

  return (
    <section
      aria-labelledby="home-your-courses"
      className="mx-auto w-full max-w-4xl px-5 pb-10 sm:px-9"
    >
      <h2
        id="home-your-courses"
        className="m-0 mb-3 font-display text-[clamp(20px,4.6vw,28px)] leading-none font-semibold tracking-tight text-ink"
      >
        {count === 1 ? "Also for your test" : "Your other courses"}
      </h2>
      <div
        className={
          count === 1
            ? "grid gap-3 md:max-w-sm"
            : "grid gap-3 md:grid-cols-2 md:gap-4"
        }
      >
        {showTheory ? (
          <CourseTile
            course="theory"
            title="Driving theory"
            line="The rules of the road, as situations you decide in."
            action={theory.label}
            href={theory.href}
            progress={
              theory.started
                ? { done: theory.done, total: theory.total, unit: "lessons" }
                : undefined
            }
            surface="returning"
          />
        ) : null}
        {showBoard ? (
          <CourseTile
            course="board"
            title="Model Town Board"
            line="Drive the examiner's board: lanes, the roundabout, routes and parking."
            action={board.label}
            href={board.href}
            progress={
              board.done > 0
                ? {
                    done: board.done,
                    total: COURSE_LEVELS.length,
                    unit: "levels",
                  }
                : undefined
            }
            surface="returning"
          />
        ) : null}
        <CourseTile
          course="signs"
          title="Road signs"
          line={`All ${SIGN_COUNT} Kenyan road signs, learnt ${ROUND_SIZE} at a time.`}
          action={
            known > 0 ? "Continue the signs" : `Start ${ROUND_SIZE} signs`
          }
          href={
            known > 0
              ? "/road-signs"
              : trainerHref(SIGN_GAMES[0]?.to ?? "/road-signs", { go: true })
          }
          progress={
            known > 0
              ? { done: known, total: SIGN_COUNT, unit: "signs known" }
              : undefined
          }
          surface="returning"
        />
      </div>
      {account ? (
        <div className="mt-4">
          <HomeAccount levelsDone={board.done} lessonsDone={theory.done} />
        </div>
      ) : null}
    </section>
  );
}
