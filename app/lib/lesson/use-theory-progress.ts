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
  readsAccount,
  useLearnerSnapshot,
  useStoreString,
} from "~/lib/progress/snapshot";

import {
  courseStops,
  lessonsDone,
  nextStop,
  type ServerLesson,
  type Stop,
  type TheoryProgress,
  theoryStarted,
} from "./course-progress";
import { type SkillBoxes, useTheoryStore } from "./theory-store";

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
  return React.useMemo(() => byLesson(lessons ?? []), [lessons]);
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
  /** Each skill's review box (the readiness count). */
  skills: SkillBoxes;
} {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const lessons = useTheoryStore((s) => s.lessons);
  const play = useTheoryStore((s) => s.play);
  const roadTests = useTheoryStore((s) => s.roadTests);
  const skills = useTheoryStore((s) => s.skills);
  // A learner page's snapshot (`snapshot.tsx`): the account's copy until
  // the phone holds it, and the database's lessons without asking again.
  const snap = useLearnerSnapshot();
  const theoryRaw = useStoreString("theory");
  const fromSnap = snap?.theoryLessons ?? null;
  const asked = useServerLessons(server && mounted && fromSnap === null);
  const remote = React.useMemo(
    () => (fromSnap ? byLesson(fromSnap) : asked),
    [fromSnap, asked],
  );
  return React.useMemo(() => {
    const account =
      snap && (!mounted || readsAccount(snap)) ? parseTheory(theoryRaw) : null;
    const progress = account
      ? account
      : mounted
        ? { lessons, play, roadTests, skills }
        : { lessons: {}, play: {}, roadTests: {}, skills: {} };
    const stops = courseStops(
      THEORY_COURSE.chapters,
      progress,
      undefined,
      mounted || snap ? remote : {},
    );
    return {
      ready: mounted || snap !== null,
      started: theoryStarted(progress),
      stops,
      next: nextStop(stops),
      ...lessonsDone(stops),
      skills: progress.skills,
    };
  }, [mounted, lessons, play, roadTests, skills, remote, snap, theoryRaw]);
}

/** The saved theory store (its localStorage string) as progress. */
function parseTheory(raw: string | null): TheoryProgress & {
  skills: SkillBoxes;
} {
  try {
    const state = (
      JSON.parse(raw || "{}") as {
        state?: Partial<TheoryProgress & { skills: SkillBoxes }>;
      }
    ).state;
    return {
      lessons: state?.lessons ?? {},
      play: state?.play ?? {},
      roadTests: state?.roadTests ?? {},
      skills: state?.skills ?? {},
    };
  } catch {
    return { lessons: {}, play: {}, roadTests: {}, skills: {} };
  }
}

function byLesson(
  lessons: readonly LessonProgressRow[],
): Record<string, ServerLesson> {
  return Object.fromEntries(
    lessons.map((l) => [
      l.lessonId,
      { weightDone: l.weightDone, done: l.done, doneAt: l.doneAt },
    ]),
  );
}
