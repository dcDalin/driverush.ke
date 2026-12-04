/**
 * `/home`: the signed-in learner's own home, "What should we do today?"
 * (`HomeToday`): where they left off on the board, the signs and theory.
 * Behind the wall (owner, 2026-12-04); `/` sends a signed-in visitor here.
 * Then the quiet row of the driving schools whose colours the cars wear.
 */
import * as React from "react";

import { HomeSchools } from "~/components/home/home-schools";
import { HomeToday } from "~/components/home/home-today";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import { warmBoard, warmScenes } from "~/lib/three/warm";

export function meta() {
  return [
    { title: "Home | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export default function AppHome() {
  // The board leads, so its 3D (and the physics) is fetched once the page
  // is idle: Continue then opens the table with no wait. A learner who has
  // begun theory gets the lesson scenes' 3D too. Never on data saver or 2G
  // (`app/lib/three/warm.ts`).
  const theory = useTheoryProgress();
  const theoryStarted = theoryOn() && theory.started;
  React.useEffect(() => warmBoard(), []);
  React.useEffect(
    () => (theoryStarted ? warmScenes() : undefined),
    [theoryStarted],
  );
  return (
    <main className="min-h-screen text-ink">
      <HomeToday />
      <HomeSchools />
    </main>
  );
}
