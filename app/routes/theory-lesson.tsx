/**
 * `/theory/:chapter/:lesson`: one theory lesson in the player. Kept out of
 * search (there is nothing to read until you play). `?preview=1` opens every
 * block with its answer marked and saves nothing (the authoring preview,
 * linked from `/tools/lessons`), and works while theory is switched off.
 */
import * as React from "react";
import { data } from "react-router";

import { LoadingPanel } from "~/components/brand/traffic-loader";
import { LessonNotSaved } from "~/components/lesson/lesson-not-saved";
import { LessonPlayer } from "~/components/lesson/lesson-player";
import { LessonWall } from "~/components/lesson/lesson-wall";
import {
  findLesson,
  lessonPath,
  roadTestPath,
  THEORY_PATH,
} from "~/content/theory/course";
import { chapterReturn } from "~/lib/lesson/course-tree";
import { lessonPromise, loadLesson } from "~/lib/lesson/lesson-modules";
import { ideaOf, objectiveOf } from "~/lib/lesson/lesson-types";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { THEORY_LESSONS } from "~/lib/lesson/theory-lessons";
import { lessonFree, useLessonWall } from "~/lib/lesson/theory-paywall";

import type { Route } from "./+types/theory-lesson";

/**
 * What comes next in the course after this lesson: the next lesson of the
 * chapter, or the chapter's road test after its last one. A preview goes
 * from lesson to lesson.
 */
function nextInCourse(
  place: NonNullable<ReturnType<typeof findLesson>>,
  preview: boolean,
): { title: string; href: string } | null {
  const { next, chapter } = place;
  if (next && (preview || next.chapter.id === chapter.id)) {
    return {
      title: next.lesson.title,
      href: `${lessonPath(next.chapter, next.lesson)}${preview ? "?preview=1" : ""}`,
    };
  }
  if (preview) return null;
  return {
    title: `Road test: ${chapter.title}`,
    href: roadTestPath(chapter),
  };
}

/**
 * Everything the page needs comes from code: the course's outline and the
 * lesson's own chunk. So the server and the phone work it out the same way,
 * and a move to a lesson asks the server nothing (with the chunk saved, it
 * opens with no connection).
 */
async function lessonData({
  params,
  url,
}: {
  params: { chapter?: string; lesson?: string };
  url: URL;
}) {
  const preview = url.searchParams.get("preview") === "1";
  const place = findLesson(params.chapter, params.lesson);
  if (!place || (!theoryOn() && !preview)) {
    throw data("Not found", { status: 404 });
  }
  const lesson = await loadLesson(place.lesson.file);
  return {
    preview,
    file: place.lesson.file,
    lessonId: place.lesson.id,
    title: place.lesson.title,
    chapterTitle: `Chapter ${place.chapter.n}: ${place.chapter.title}`,
    objective: objectiveOf(lesson),
    blocks: lesson.blocks,
    free: lessonFree(place.chapter, place.lesson),
    next: nextInCourse(place, preview),
    chapterId: place.chapter.id,
  };
}

export function loader({ params, url }: Route.LoaderArgs) {
  return lessonData({ params, url });
}

/** On a move from another page: worked out on the phone, no server. */
export function clientLoader({ params, url }: Route.ClientLoaderArgs) {
  return lessonData({ params, url });
}

/**
 * With no connection, a lesson whose chunk was never saved cannot open:
 * say so, rather than the app's "road closed". Anything else is the root's.
 */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return <LessonNotSaved />;
  }
  throw error;
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `${loaderData?.title ?? "Lesson"} · DriveRush` },
    ...(loaderData
      ? [{ name: "description", content: loaderData.objective }]
      : []),
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function TheoryLesson({ loaderData }: Route.ComponentProps) {
  return (
    <React.Suspense fallback={<LoadingPanel label="Opening the lesson" />}>
      <Lesson data={loaderData} />
    </React.Suspense>
  );
}

function Lesson({ data: d }: { data: Route.ComponentProps["loaderData"] }) {
  const lesson = React.use(lessonPromise(d.file));
  const walled = useLessonWall(d.free) && !d.preview;
  if (walled) return <LessonWall lessonId={d.lessonId} title={d.title} />;
  return (
    <LessonPlayer
      key={d.lessonId}
      course={THEORY_LESSONS}
      lessonId={d.lessonId}
      title={d.title}
      chapterTitle={d.chapterTitle}
      blocks={d.blocks}
      uses={lesson.uses}
      idea={ideaOf(lesson)}
      Body={lesson.default}
      preview={d.preview}
      next={d.next}
      exitTo={
        d.preview ? "/tools/lessons" : chapterReturn(THEORY_PATH, d.chapterId)
      }
    />
  );
}
