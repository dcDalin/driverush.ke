import { Button } from "@workspace/ui/components/ui/button";
import { Link } from "react-router";

import { clockLabel, type LiveClass } from "~/lib/classes";

import type { ClassDone } from "./class-room";

const HEADLINE: Record<ClassDone["reason"], string> = {
  ended: "Class ended",
  left: "You left the class",
  removed: "You were taken out of the class",
  banned: "You can't come back into this class",
};

/** After the class: how long, who drove, and the way back. */
export function ClassSummary({
  liveClass,
  seconds,
  drivers,
  reason,
}: {
  liveClass: LiveClass;
} & ClassDone) {
  const left = reason !== "ended";
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center gap-5 px-4 py-16 text-center">
      <p className="text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">
        {HEADLINE[reason]}
      </p>
      <h1 className="font-headline text-4xl tracking-tight text-ink">
        {liveClass.title}
      </h1>
      <dl className="grid w-full grid-cols-2 gap-3">
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="text-xs text-ink-3">
            {left ? "You were in" : "It ran"}
          </dt>
          <dd className="font-display text-2xl font-semibold text-ink">
            {clockLabel(seconds)}
          </dd>
        </div>
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="text-xs text-ink-3">Drove</dt>
          <dd className="font-display text-2xl font-semibold text-ink">
            {drivers.length}
          </dd>
        </div>
      </dl>
      {drivers.length > 0 ? (
        <p className="text-sm text-ink-3">Drivers: {drivers.join(", ")}</p>
      ) : null}
      <Button asChild variant="rush" className="rounded-full">
        <Link to="/">Back to my classes</Link>
      </Button>
    </main>
  );
}
