/**
 * `/model-town-board/learn/:lesson`: a lesson level of the board course in
 * the lesson player (owner, 2026-12-04: lessons teach, drives practise).
 * Kept out of search, like a theory lesson. `?preview=1` opens every block
 * with its answer marked and saves nothing (the authoring preview).
 *
 * Free as the level is (`levelFree`: the first two units, and each later
 * unit's opening levels); otherwise the board's own pass wall.
 */
import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import * as React from "react";
import { data } from "react-router";

import { PassWall } from "~/components/board/pass-wall";
import { BoardStageHost } from "~/components/lesson/board/board-stage-host";
import { LessonNotSaved } from "~/components/lesson/lesson-not-saved";
import { LessonPlayer } from "~/components/lesson/lesson-player";
import { BOARD_LESSON_FILES } from "~/content/board/lessons";
import { BOARD_LESSONS } from "~/lib/board/board-lessons";
import { levelAfter, levelById, unitOf } from "~/lib/board/curriculum";
import { levelFree } from "~/lib/board/paywall";
import { levelHref } from "~/lib/board-guides";
import { lessonPromise, loadLesson } from "~/lib/lesson/lesson-modules";
import { ideaOf, objectiveOf } from "~/lib/lesson/lesson-types";
import { useLessonWall } from "~/lib/lesson/theory-paywall";

import type { Route } from "./+types/board-lesson";

/** Worked out the same on the server and the phone, from code alone. */
async function lessonData({
  params,
  url,
}: {
  params: { lesson?: string };
  url: URL;
}) {
  const preview = url.searchParams.get("preview") === "1";
  const level = levelById(params.lesson);
  const file = level ? BOARD_LESSON_FILES[level.id] : undefined;
  if (!level || level.kind !== "lesson" || !file) {
    throw data("Not found", { status: 404 });
  }
  const lesson = await loadLesson(file, "board");
  const after = levelAfter(level);
  return {
    preview,
    file,
    levelId: level.id,
    title: level.title,
    eyebrow: `Level ${level.n} · ${unitOf(level).title}`,
    objective: objectiveOf(lesson),
    blocks: lesson.blocks,
    free: levelFree(level),
    next: after ? { title: after.title, href: levelHref(after.id) } : null,
  };
}

export function loader({ params, url }: Route.LoaderArgs) {
  return lessonData({ params, url });
}

/** On a move from another page: worked out on the phone, no server. */
export function clientLoader({ params, url }: Route.ClientLoaderArgs) {
  return lessonData({ params, url });
}

/** With no connection and the lesson never saved: say so. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return <LessonNotSaved />;
  }
  throw error;
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    {
      title: `${loaderData?.title ?? "Lesson"} · Model Town Board · DriveRush`,
    },
    ...(loaderData
      ? [{ name: "description", content: loaderData.objective }]
      : []),
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function BoardLesson({ loaderData }: Route.ComponentProps) {
  return (
    <React.Suspense fallback={<LoadingPanel label="Opening the lesson" />}>
      <Lesson data={loaderData} />
    </React.Suspense>
  );
}

function Lesson({ data: d }: { data: Route.ComponentProps["loaderData"] }) {
  const lesson = React.use(lessonPromise(d.file, "board"));
  const walled = useLessonWall(d.free) && !d.preview;
  const level = levelById(d.levelId);
  if (walled && level) return <PassWall level={level} />;
  // One real 3D table for the whole lesson, loaded as it opens when any
  // step shows the board (owner, 2026-12-04).
  const warm = (lesson.uses ?? []).some((tag) => BOARD_TAGS.has(tag));
  return (
    <BoardStageHost key={d.levelId} warm={warm}>
      <LessonPlayer
        course={BOARD_LESSONS}
        lessonId={d.levelId}
        title={d.title}
        chapterTitle={d.eyebrow}
        blocks={d.blocks}
        uses={lesson.uses}
        idea={ideaOf(lesson)}
        Body={lesson.default}
        preview={d.preview}
        next={d.next}
        exitTo={d.preview ? "/tools/lessons" : "/model-town-board/levels"}
      />
    </BoardStageHost>
  );
}

/** The tags that put the 3D table on screen. */
const BOARD_TAGS = new Set([
  "BoardLook",
  "BoardFind",
  "RoutePlan",
  "RouteWatch",
]);
