/**
 * The theory course's stops for this learner, read from the theory store
 * once the page has mounted (the store lives in this phone's storage; the
 * server and the first render draw a learner who has not started).
 *
 * With `server`, a signed-in learner's lessons are also asked of the
 * database (`/api/me/theory-progress`, Gonasi's lesson progress) and each
 * lesson takes the higher of the two: played on another phone, it shows
 * here before its saved copy arrives. Offline, or before it answers, the
 * phone's own count stands. Asked at most once a minute.
 */
import * as React from "react";
import { useFetcher } from "react-router";

import { THEORY_COURSE } from "~/content/theory/course";
import type { LessonProgressRow } from "~/database/progress/theory";
import { useSession } from "~/lib/auth/session";

import {
  courseStops,
  lessonsDone,
  nextStop,
  type ServerLesson,
  type Stop,
  theoryStarted,
} from "./course-progress";
import { useTheoryStore } from "./theory-store";

let askedAt = 0;

function useServerLessons(on: boolean): Record<string, ServerLesson> {
  const session = useSession();
  const fetcher = useFetcher<{ lessons: LessonProgressRow[] }>({
    key: "theory-progress",
  });
  const want = on && session.status === "signed-in";
  const idle = fetcher.state === "idle";
  const { load } = fetcher;
  React.useEffect(() => {
    if (!want || !idle) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (Date.now() - askedAt < 60_000) return;
    askedAt = Date.now();
    void load("/api/me/theory-progress");
  }, [want, idle, load]);
  const lessons = want ? fetcher.data?.lessons : undefined;
  return React.useMemo(
    () =>
      Object.fromEntries(
        (lessons ?? []).map((l) => [
          l.lessonId,
          { weightDone: l.weightDone, done: l.done, doneAt: l.doneAt },
        ]),
      ),
    [lessons],
  );
}

export function useTheoryProgress({
  server = false,
}: {
  /** Also ask the database (the course page, theory home). */
  server?: boolean;
} = {}): {
  ready: boolean;
  started: boolean;
  stops: Stop[];
  next: Stop | null;
  done: number;
  total: number;
} {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const lessons = useTheoryStore((s) => s.lessons);
  const play = useTheoryStore((s) => s.play);
  const roadTests = useTheoryStore((s) => s.roadTests);
  const remote = useServerLessons(server && mounted);
  return React.useMemo(() => {
    const progress = mounted
      ? { lessons, play, roadTests }
      : { lessons: {}, play: {}, roadTests: {} };
    const stops = courseStops(
      THEORY_COURSE.chapters,
      progress,
      undefined,
      mounted ? remote : {},
    );
    return {
      ready: mounted,
      started: theoryStarted(progress),
      stops,
      next: nextStop(stops),
      ...lessonsDone(stops),
    };
  }, [mounted, lessons, play, roadTests, remote]);
}
