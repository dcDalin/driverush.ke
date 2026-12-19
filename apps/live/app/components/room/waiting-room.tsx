import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Link } from "react-router";

import { BoardStage } from "~/components/board-stage";
import { LiveHeader } from "~/components/live-header";
import { clockLabel, type LiveClass } from "~/lib/classes";

/** Learners wait here, watching the board, until the class starts. */
export function WaitingRoom({
  liveClass,
  now,
  waiting,
}: {
  liveClass: LiveClass;
  now: Date;
  waiting: number;
}) {
  const left = (liveClass.startsAt.getTime() - now.getTime()) / 1000;
  return (
    <>
      <LiveHeader />
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="outline">Starts in {clockLabel(left)}</Badge>
          <span className="text-sm text-ink-3">{waiting} people waiting</span>
        </div>
        <h1 className="font-headline text-4xl tracking-tight text-ink">
          {liveClass.instructor} will start <em className="text-rush">soon</em>
        </h1>
        <p className="max-w-2xl text-ink-3">
          {liveClass.about} Look around the board while you wait; the class
          starts on its own when your instructor is ready.
        </p>
        <BoardStage
          className="aspect-[4/3] w-full sm:aspect-video"
          caption="The board, getting ready"
        />
        <Button asChild variant="quiet" className="self-start rounded-full">
          <Link to="/">Leave</Link>
        </Button>
      </main>
    </>
  );
}
