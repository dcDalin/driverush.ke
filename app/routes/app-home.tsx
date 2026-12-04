/**
 * `/home`: the signed-in learner's own home, "What should we do today?"
 * (`HomeToday`): where they left off on the board, the signs and theory.
 * Behind the wall (owner, 2026-12-04); `/` sends a signed-in visitor here.
 * Then the quiet row of the driving schools whose colours the cars wear.
 */
import { HomeSchools } from "~/components/home/home-schools";
import { HomeToday } from "~/components/home/home-today";

export function meta() {
  return [
    { title: "Home | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export default function AppHome() {
  return (
    <main className="min-h-screen text-ink">
      <HomeToday />
      <HomeSchools />
    </main>
  );
}
