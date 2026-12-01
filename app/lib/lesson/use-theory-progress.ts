/**
 * The theory course's stops for this learner, read from the theory store
 * once the page has mounted (the store lives in this phone's storage; the
 * server and the first render draw a learner who has not started).
 */
import * as React from "react";

import { THEORY_COURSE } from "~/content/theory/course";

import {
  courseStops,
  lessonsDone,
  nextStop,
  type Stop,
  theoryStarted,
} from "./course-progress";
import { useTheoryStore } from "./theory-store";

export function useTheoryProgress(): {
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
  return React.useMemo(() => {
    const progress = mounted
      ? { lessons, play, roadTests }
      : { lessons: {}, play: {}, roadTests: {} };
    const stops = courseStops(THEORY_COURSE.chapters, progress);
    return {
      ready: mounted,
      started: theoryStarted(progress),
      stops,
      next: nextStop(stops),
      ...lessonsDone(stops),
    };
  }, [mounted, lessons, play, roadTests]);
}
