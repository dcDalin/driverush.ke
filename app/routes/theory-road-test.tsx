/**
 * `/theory/:chapter/road-test`: a chapter's road test, its checkpoint
 * (`session-player.tsx`): the chapter's questions together, 80% right first
 * time to pass and earn its plate. Free with the chapter (chapters 1 to 3),
 * else with a pass. Behind `VITE_THEORY`, kept out of search.
 */
import { data } from "react-router";

import { LessonWall } from "~/components/lesson/lesson-wall";
import { SessionPlayer } from "~/components/lesson/session-player";
import { chapterById, roadTestId } from "~/content/theory/course";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { FREE_CHAPTERS, useLessonWall } from "~/lib/lesson/theory-paywall";

import type { Route } from "./+types/theory-road-test";

function roadTestData(chapterId: string | undefined) {
  const chapter = chapterById(chapterId);
  if (!theoryOn() || !chapter) throw data("Not found", { status: 404 });
  return {
    chapterId: chapter.id,
    title: `Road test: ${chapter.title}`,
    free: chapter.n <= FREE_CHAPTERS,
    level: roadTestId(chapter),
  };
}

export function loader({ params }: Route.LoaderArgs) {
  return roadTestData(params.chapter);
}

/** On a move from another page: worked out on the phone, no server. */
export function clientLoader({ params }: Route.ClientLoaderArgs) {
  return roadTestData(params.chapter);
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `${loaderData?.title ?? "Road test"} · DriveRush` },
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function TheoryRoadTest({ loaderData }: Route.ComponentProps) {
  const walled = useLessonWall(loaderData.free);
  if (walled) {
    return <LessonWall lessonId={loaderData.level} title={loaderData.title} />;
  }
  return (
    <SessionPlayer
      key={loaderData.chapterId}
      kind="road_test"
      chapterId={loaderData.chapterId}
    />
  );
}
