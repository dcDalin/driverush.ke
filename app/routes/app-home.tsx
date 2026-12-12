/**
 * `/home`: the signed-in learner's own home, "What should we do today?"
 * (`HomeToday`): where they left off on the board, the signs and theory.
 * Behind the wall (owner, 2026-12-04); `/` sends a signed-in visitor here.
 * Then the quiet row of the driving schools whose colours the cars wear.
 */
import * as React from "react";

import { WithSnapshot } from "~/components/data/with-snapshot";
import { HomeSchools } from "~/components/home/home-schools";
import { HomeSkeleton } from "~/components/home/home-skeleton";
import { HomeToday } from "~/components/home/home-today";
import { PushOptIn } from "~/components/push/push-opt-in";
import { signedInOf } from "~/lib/auth/gate.server";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { usePracticeStreak } from "~/lib/practice-streak";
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
  // The push opt-in at a proud moment (2026-12-12): three days in a row.
  const streak = usePracticeStreak();
  return (
    <>
      <HomeToday />
      {streak && streak.days >= 3 ? (
        <div className="mx-auto -mt-4 w-full max-w-xl px-5 pb-8">
          <PushOptIn surface="home" />
        </div>
      ) : null}
    </>
  );
}
