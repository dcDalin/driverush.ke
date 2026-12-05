/**
 * `/home`: the signed-in learner's own home, "What should we do today?"
 * (`HomeToday`): where they left off on the board, the signs and theory.
 * Behind the wall (owner, 2026-12-04); `/` sends a signed-in visitor here.
 * Then the quiet row of the driving schools whose colours the cars wear.
 */
import * as React from "react";

import { WithSnapshot } from "~/components/data/with-snapshot";
import { HomeSchools } from "~/components/home/home-schools";
import { HomeToday } from "~/components/home/home-today";
import {
  Skeleton,
  SkeletonCard,
  SkeletonGroup,
} from "~/components/ui/skeleton";
import { signedInOf } from "~/lib/auth/gate.server";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { learnerSnapshot } from "~/lib/progress/snapshot.server";
import { learnerClientLoader } from "~/lib/progress/snapshot-phone";
import { warmBoard, warmScenes } from "~/lib/three/warm";

import type { Route } from "./+types/app-home";

export function meta() {
  return [
    { title: "Home | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/**
 * The learner's progress streams in with the page (`~/lib/progress/snapshot`):
 * the frame at once with a skeleton, "What should we do today?" with the
 * learner's own Continue in the same response.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const signedIn = signedInOf(context);
  return { snapshot: learnerSnapshot(request, signedIn) };
}

/** Moving here from another page: the phone's copy, at once and offline. */
export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
  return learnerClientLoader(serverLoader);
}

export default function AppHome({ loaderData }: Route.ComponentProps) {
  return (
    <main className="min-h-screen text-ink">
      <WithSnapshot snapshot={loaderData.snapshot} fallback={<HomeSkeleton />}>
        <HomeBody />
      </WithSnapshot>
      <HomeSchools />
    </main>
  );
}

function HomeBody() {
  // The board leads, so its 3D (and the physics) is fetched once the page
  // is idle: Continue then opens the table with no wait. A learner who has
  // begun theory gets the lesson scenes' 3D too. Never on data saver or 2G
  // (`app/lib/three/warm.ts`).
  const theory = useTheoryProgress();
  const theoryStarted = theory.started;
  React.useEffect(() => warmBoard(), []);
  React.useEffect(
    () => (theoryStarted ? warmScenes() : undefined),
    [theoryStarted],
  );
  return <HomeToday />;
}

/** Home's place while the learner's progress streams in. */
function HomeSkeleton() {
  return (
    <SkeletonGroup
      label="Loading your home"
      className="mx-auto w-full max-w-xl px-5 pt-8 pb-10 sm:pt-14"
    >
      <Skeleton className="mb-3 h-3.5 w-32" />
      <h1 className="m-0 mb-6 font-headline text-[clamp(36px,7vw,52px)] leading-[1.05] font-normal tracking-tight text-ink [&_em]:text-rush [&_em]:italic">
        What should we do <em>today?</em>
      </h1>
      <SkeletonCard className="min-h-[260px]" />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
    </SkeletonGroup>
  );
}
