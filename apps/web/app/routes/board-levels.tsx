/**
 * `/model-town-board/levels`: every level of the board course as a picture to
 * pick from. The Board page starts the course or carries on with it. This is
 * where a learner looks over all of it and jumps to any level.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { Link } from "react-router";

import { PassChip } from "~/components/account/my-passes";
import { LevelPicker } from "~/components/board/level-picker";
import { WithSnapshot } from "~/components/data/with-snapshot";
import { PageHero } from "~/components/page/page-hero";
import { signedInOf } from "~/lib/auth/gate.server";
import { COURSE_LEVELS, doneCount, UNITS } from "~/lib/board/curriculum";
import {
  BOARD_LEVELS_DESCRIPTION,
  BOARD_LEVELS_PATH,
  BOARD_LEVELS_TITLE,
  BOARD_PATH,
  BOARD_PLAY_PATH,
} from "~/lib/board-guides";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { learnerSnapshot } from "~/lib/progress/snapshot.server";
import { learnerClientLoader } from "~/lib/progress/snapshot-phone";
import { BOARD_KEYWORDS, breadcrumbLd, graphLd, pageMeta } from "~/lib/site";
import { useCourseProgress } from "~/lib/use-course-progress";

import type { Route } from "./+types/board-levels";

const TOTAL = COURSE_LEVELS.length;
const UNIT_COUNT = UNITS.filter((unit) => unit.id !== "mock").length;

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: BOARD_LEVELS_TITLE,
      description: BOARD_LEVELS_DESCRIPTION,
      path: BOARD_LEVELS_PATH,
      extraKeywords: BOARD_KEYWORDS,
      ogImage: ogCardPath("board"),
      ogImageAlt: ogCardAlt("board"),
    }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Model Town Board", url: BOARD_PATH },
        { name: "All levels", url: BOARD_LEVELS_PATH },
      ]),
    ),
  ];
}

/**
 * The learner's progress streams in with the page (`~/lib/progress/snapshot`):
 * the frame at once with a skeleton, the levels in the same response.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const signedIn = signedInOf(context);
  return { snapshot: learnerSnapshot(request, signedIn) };
}

/** Moving here from another page: the phone's copy, at once and offline. */
export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
  return learnerClientLoader(serverLoader);
}

export default function BoardLevelsPage({ loaderData }: Route.ComponentProps) {
  return (
    <WithSnapshot
      snapshot={loaderData.snapshot}
      fallback={<BoardLevelsSkeleton />}
    >
      <BoardLevelsBody />
    </WithSnapshot>
  );
}

function BoardLevelsSkeleton() {
  return (
    <main className="min-h-screen text-ink">
      <SkeletonGroup label="Loading the levels">
        <PageHero
          size="md"
          eyebrow="Model Town Board"
          title={
            <>
              All <em>levels</em>
            </>
          }
          lede={
            <>
              {TOTAL} levels in {UNIT_COUNT} units, in the order you learn them.
              Tap a picture to play that level; you can skip ahead.
            </>
          }
        />
        <div className="mx-auto grid w-full max-w-5xl gap-3 px-5 pb-20 sm:grid-cols-2 sm:px-9 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      </SkeletonGroup>
    </main>
  );
}

function BoardLevelsBody() {
  const saved = useCourseProgress();
  const done = saved ? doneCount(saved) : 0;

  return (
    <main className="min-h-screen text-ink">
      <PageHero
        size="md"
        eyebrow={
          <Link
            to={BOARD_PATH}
            className="text-ink-3 no-underline hover:text-ink hover:underline"
          >
            Model Town Board
          </Link>
        }
        title={
          <>
            All <em>levels</em>
          </>
        }
        lede={
          <>
            {TOTAL} levels in {UNIT_COUNT} units, in the order you learn them.
            Tap a picture to play that level; you can skip ahead.
            {saved && done > 0 && (
              <>
                {" "}
                <strong className="font-semibold text-ink">
                  {done} of {TOTAL} done.
                </strong>
              </>
            )}
          </>
        }
      />

      <div className="mx-auto w-full max-w-5xl px-5 pb-20 sm:px-9">
        {/* Which pass is playing, for a learner with more than one. */}
        <div className="mb-6 flex justify-center empty:hidden">
          <PassChip className="rounded-full" />
        </div>
        <LevelPicker reveal stripClassName="top-16" />

        <p className="m-0 mt-12 text-center">
          <Button variant="quiet-rush" asChild>
            <Link to={`${BOARD_PLAY_PATH}?learn=1`}>Explore the board</Link>
          </Button>
        </p>
      </div>
    </main>
  );
}
