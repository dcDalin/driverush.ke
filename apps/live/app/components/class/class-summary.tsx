import { Button } from "@workspace/ui/components/ui/button";
import { Link } from "react-router";

import type { Note } from "~/lib/class/store";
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
  notes,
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
      {notes.length > 0 ? <Notes notes={notes} /> : null}
      <Button asChild variant="rush" className="rounded-full">
        <Link to="/">Back to my classes</Link>
      </Button>
    </main>
  );
}

/**
 * The class's notes, as a learner takes them away: each step a heading,
 * what the instructor said and pointed out under it, each poll's answer.
 */
function Notes({ notes }: { notes: Note[] }) {
  const sections: {
    title: string | null;
    step: string | null;
    lines: Note[];
  }[] = [];
  for (const n of notes) {
    if (n.kind === "topic") {
      sections.push({ title: n.text, step: n.step, lines: [] });
      continue;
    }
    if (!sections.length) sections.push({ title: null, step: null, lines: [] });
    sections.at(-1)!.lines.push(n);
  }
  return (
    <section
      aria-labelledby="class-notes"
      className="w-full rounded-2xl bg-paper-2 p-5 text-left"
    >
      <h2
        id="class-notes"
        className="mb-3 font-display text-lg font-semibold text-ink"
      >
        Your notes from this class
      </h2>
      <div className="flex flex-col gap-4">
        {sections.map((section, i) => (
          <div key={i}>
            {section.title ? (
              <h3 className="mb-1.5 text-sm font-semibold text-ink">
                {section.step ? (
                  <span className="mr-2 text-xs font-bold text-route-cyan">
                    {section.step}
                  </span>
                ) : null}
                {section.title}
              </h3>
            ) : null}
            {section.lines.length ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-ink-2">
                {section.lines.map((n) => (
                  <li key={n.id}>
                    {n.kind === "answer" ? (
                      <span className="mr-1.5 font-semibold text-kenya-green">
                        Answer
                      </span>
                    ) : null}
                    {n.text}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
