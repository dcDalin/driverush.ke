/**
 * `/school/:schoolId/theory` (owner, 2026-12-03): how the school's current
 * students are doing in the theory course, lesson by lesson, and one
 * lesson step by step (`?lesson=`). Owners and admins; learners redo
 * lessons to raise their score, so the best, the first go and the goes it
 * took are all here (`components/school/theory-board.tsx`).
 */
import { data } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FrameError } from "~/components/school/frame-error";
import {
  TheoryLessonSteps,
  TheoryOverview,
  TheoryOverviewSkeleton,
} from "~/components/school/theory-board";
import { SkeletonGroup, SkeletonRows } from "~/components/ui/skeleton";
import {
  schoolTheoryLesson,
  schoolTheoryOverview,
} from "~/database/schools/theory";
import { getRequestClient } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/theory";

export function meta() {
  return [
    { title: "Theory | School dashboard | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  if (!caller.signedIn) return data(null, { headers });
  const lesson = url.searchParams.get("lesson");
  // The class's numbers stream in behind the course's tables (owner,
  // 2026-12-05). Refused (not this school's): the page shows nothing.
  const read = stream(
    Promise.all([
      schoolTheoryOverview(supabase, params.schoolId),
      lesson
        ? schoolTheoryLesson(supabase, params.schoolId, lesson)
        : Promise.resolve(null),
    ]).then(
      ([overview, steps]) => ({ overview, steps }),
      (error: unknown) => {
        if ((error as { code?: string }).code === "42501") return null;
        throw error;
      },
    ),
  );
  return data({ lesson, read }, { headers });
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <FrameError error={error} />;
}

export default function SchoolTheory({ loaderData }: Route.ComponentProps) {
  const known = useSeen<Theory>("school-theory");
  if (!loaderData) return null;
  const { lesson } = loaderData;
  const body = ({ overview, steps }: Theory) => {
    const title = overview.find((r) => r.level_id === lesson)?.title;
    return lesson && steps && title ? (
      <TheoryLessonSteps title={title} rows={steps} />
    ) : (
      <TheoryOverview rows={overview} />
    );
  };
  return (
    <>
      <PageHeader
        title="Theory"
        description="Your current students in the theory course. Learners can redo a lesson to beat their score: best is their top score, first go is how they did the first time."
      />
      <Streamed
        resolve={loaderData.read}
        fallback={
          known ? (
            body(known)
          ) : lesson ? (
            <SkeletonGroup label="Loading the lesson">
              <SkeletonRows rows={6} />
            </SkeletonGroup>
          ) : (
            <TheoryOverviewSkeleton />
          )
        }
      >
        {(theory) =>
          theory ? (
            <>
              <Seen name="school-theory" value={theory} />
              {body(theory)}
            </>
          ) : null
        }
      </Streamed>
    </>
  );
}

type Theory = {
  overview: Awaited<ReturnType<typeof schoolTheoryOverview>>;
  steps: Awaited<ReturnType<typeof schoolTheoryLesson>> | null;
};
