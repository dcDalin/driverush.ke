import { Icon } from "@workspace/ui/components/icons/icon";
import { CalendarIcon } from "@workspace/ui/components/icons/icons";
import { Suspense } from "react";
import { Await, useLoaderData } from "react-router";

import { ClassCard } from "~/components/class-card";
import { LiveHeader } from "~/components/live-header";
import { SampleNote } from "~/components/sample-note";
import { sampleClasses, splitClasses } from "~/lib/classes";
import { fetchHealth } from "~/lib/health";
import { useNow } from "~/lib/use-now";
import { useSignedIn } from "~/lib/use-signed-in";

/** My classes (`/`): today's and coming classes, then past ones to watch again. */
export function loader() {
  const now = new Date();
  // Which Cloudflare data centre answered (the spike's S3): never waited on.
  return { now, classes: sampleClasses(now), health: fetchHealth() };
}

export function Component() {
  const { now: loadedAt, classes, health } = useLoaderData<typeof loader>();
  const { me, env } = useSignedIn();
  const now = useNow(loadedAt);
  const { coming, ended } = splitClasses(classes, now);
  const first = me.name.split(/\s+/)[0] ?? me.name;

  return (
    <>
      <title>My classes · DriveRush Live</title>
      <LiveHeader />
      <main className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-10">
        <div className="flex flex-col gap-2">
          <h1 className="font-headline text-4xl tracking-tight text-ink sm:text-5xl">
            Hello {first}, here are <em className="text-rush">your classes</em>
          </h1>
          <p className="max-w-2xl text-ink-3">
            The Model Town Board, taught live by your driving school. Join a
            class to watch, ask, and take the wheel.
          </p>
        </div>

        <SampleNote />

        <section className="flex flex-col gap-3" aria-labelledby="coming">
          <h2
            id="coming"
            className="font-display text-xl font-semibold text-ink"
          >
            Now and next
          </h2>
          {coming.length > 0 ? (
            coming.map((liveClass) => (
              <ClassCard
                key={liveClass.id}
                liveClass={liveClass}
                now={now}
                mainOrigin={env.MAIN_ORIGIN}
              />
            ))
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line p-6 text-ink-3">
              <Icon icon={CalendarIcon} />
              No classes coming up. Your school will invite you when it
              schedules one.
            </div>
          )}
        </section>

        {ended.length > 0 ? (
          <section className="flex flex-col gap-3" aria-labelledby="past">
            <h2
              id="past"
              className="font-display text-xl font-semibold text-ink"
            >
              Watch again
            </h2>
            {ended.map((liveClass) => (
              <ClassCard
                key={liveClass.id}
                liveClass={liveClass}
                now={now}
                mainOrigin={env.MAIN_ORIGIN}
              />
            ))}
          </section>
        ) : null}

        {/* For us, while it is built: never on the live site. */}
        {env.APP_ENV === "production" ? null : (
          <footer className="text-xs text-ink-3">
            <Suspense fallback="Live server: checking">
              <Await resolve={health}>
                {(answer) =>
                  answer
                    ? `Live server: ${answer.env}${answer.colo ? `, ${answer.colo}` : ""}`
                    : "Live server: not answering"
                }
              </Await>
            </Suspense>
          </footer>
        )}
      </main>
    </>
  );
}
