/**
 * The theory course, as the lesson player sees it (`lesson-course.ts`):
 * progress on the own track, Review and Mistakes, and the course's own next
 * stop on the end card.
 */
import { THEORY_COURSE } from "~/content/theory/course";
import { analytics } from "~/lib/analytics";

import { courseStops, nextStop } from "./course-progress";
import type { LessonCourse } from "./lesson-course";
import { pickMistakes } from "./review";
import { REVIEW_BLOCKS } from "./review-blocks.gen";
import { lessonDrill } from "./theory-drills";
import { blockAnswered, lessonFinished, lessonStarted } from "./theory-events";
import { useTheoryStore } from "./theory-store";

export const THEORY_LESSONS: LessonCourse = {
  id: "theory",
  store: useTheoryStore,
  surface: "theory",
  backLabel: "Back to the course",
  started: (lessonId, from, attempt) => {
    lessonStarted(lessonId, attempt);
    analytics.theoryLessonStarted({ lesson: lessonId, from });
  },
  answered: blockAnswered,
  finished: (lessonId, run) => {
    lessonFinished(lessonId, {
      attempt: run.attempt,
      score: run.score,
      stars: run.stars,
    });
    analytics.theoryLessonCompleted({
      lesson: lessonId,
      stars: run.stars,
      score: Math.round(run.score),
      seconds: run.seconds,
    });
  },
  drill: lessonDrill,
  revised: (lessonId) => analytics.theoryLessonRevised({ lesson: lessonId }),
  upNext: () => {
    const s = useTheoryStore.getState();
    const stop = nextStop(
      courseStops(THEORY_COURSE.chapters, {
        lessons: s.lessons,
        play: s.play,
        roadTests: s.roadTests,
      }),
    );
    if (!stop) return null;
    return {
      title:
        stop.kind === "lesson"
          ? stop.lesson.title
          : `Road test, ${stop.chapter.title}`,
      href: stop.href,
    };
  },
  mistakes: (lessonId) => {
    const all = pickMistakes(
      REVIEW_BLOCKS,
      useTheoryStore.getState(),
      Infinity,
    );
    return {
      all: all.length,
      here: all.filter((b) => b.lesson === lessonId).length,
      href: "/theory/mistakes",
    };
  },
};
