/**
 * `/theory/:chapter/:lesson`: one theory lesson in the player. Kept out of
 * search (there is nothing to read until you play). `?preview=1` opens every
 * block with its answer marked and saves nothing (the authoring preview,
 * linked from `/tools/lessons`), and works while theory is switched off.
 */
import * as React from "react";
import { data } from "react-router";

import { LoadingPanel } from "~/components/brand/traffic-loader";
import { LessonPlayer } from "~/components/lesson/lesson-player";
import { LessonWall } from "~/components/lesson/lesson-wall";
import {
  findLesson,
  lessonPath,
  roadTestPath,
  THEORY_PATH,
} from "~/content/theory/course";
import { lessonPromise, loadLesson } from "~/lib/lesson/lesson-modules";
import { lessonFrontmatterSchema } from "~/lib/lesson/lesson-types";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { lessonFree, useLessonWall } from "~/lib/lesson/theory-paywall";

import type { Route } from "./+types/theory-lesson";

/**
 * What comes next on the road after this lesson: the next lesson of the
 * chapter, or the chapter's road test after its last one. A preview goes
 * from lesson to lesson.
 */
function nextOnRoad(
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

export async function loader({ params, url }: Route.LoaderArgs) {
  const preview = url.searchParams.get("preview") === "1";
  const place = findLesson(params.chapter, params.lesson);
  if (!place || (!theoryOn() && !preview)) {
    throw data("Not found", { status: 404 });
  }
  const lesson = await loadLesson(place.lesson.file);
  const frontmatter = lessonFrontmatterSchema.parse(lesson.frontmatter);
  return {
    preview,
    file: place.lesson.file,
    lessonId: place.lesson.id,
    title: place.lesson.title,
    chapterTitle: `Chapter ${place.chapter.n}: ${place.chapter.title}`,
    objective: frontmatter.objective,
    blocks: lesson.blocks,
    free: lessonFree(place.chapter, place.lesson),
    next: nextOnRoad(place, preview),
  };
}

/** On a move from another page: the lesson's chunk arrives with its data. */
export async function clientLoader({
  params,
  serverLoader,
}: Route.ClientLoaderArgs) {
  const place = findLesson(params.chapter, params.lesson);
  const [loaded] = await Promise.all([
    serverLoader(),
    place ? loadLesson(place.lesson.file) : undefined,
  ]);
  return loaded;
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
      lessonId={d.lessonId}
      title={d.title}
      chapterTitle={d.chapterTitle}
      blocks={d.blocks}
      Body={lesson.default}
      preview={d.preview}
      next={d.next}
      exitTo={d.preview ? "/tools/lessons" : THEORY_PATH}
    />
  );
}
