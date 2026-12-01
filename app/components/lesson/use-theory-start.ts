/**
 * Where the theory course's one button goes and what it says, wherever it
 * is shown: the top bar, a course tile, the home page. Before the saved
 * progress is read (on the server, and for a first visit) that is lesson 1.
 * The board's twin is `board/use-course-start.ts`.
 */
import {
  lessonPath,
  THEORY_PATH,
  theoryLessons,
} from "~/content/theory/course";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";

export function useTheoryStart() {
  const { ready, started, next, done, total } = useTheoryProgress();
  const first = theoryLessons()[0];
  const firstHref = first
    ? lessonPath(first.chapter, first.lesson)
    : THEORY_PATH;
  const base = { ready, started, done, total };
  if (!started) {
    return { ...base, href: firstHref, label: "Start lesson 1" };
  }
  if (!next) {
    return { ...base, href: THEORY_PATH, label: "See the course" };
  }
  if (next.kind === "road_test") {
    return { ...base, href: next.href, label: "Take the road test" };
  }
  return {
    ...base,
    href: next.href,
    label: next.inProgress ? "Continue the lesson" : "Next lesson",
  };
}
