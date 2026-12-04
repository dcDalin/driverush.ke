/**
 * `/school/:schoolId/theory` (owner, 2026-12-03): how the school's current
 * students are doing in the theory course, lesson by lesson, and one
 * lesson step by step (`?lesson=`). Owners and admins; learners redo
 * lessons to raise their score, so the best, the first go and the goes it
 * took are all here (`components/school/theory-board.tsx`).
 */
import { data } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { FrameError } from "~/components/school/frame-error";
import {
  TheoryLessonSteps,
  TheoryOverview,
} from "~/components/school/theory-board";
import {
  schoolTheoryLesson,
  schoolTheoryOverview,
} from "~/database/schools/theory";
import { getRequestClient } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";

import type { Route } from "./+types/theory";

export function meta() {
  return [
    { title: "Theory | School dashboard | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  // The frame draws "sign in" and "not a member"; this page has nothing.
  if (!caller.signedIn) return data(null, { headers });
  const lesson = url.searchParams.get("lesson");
  try {
    const [overview, steps] = await Promise.all([
      schoolTheoryOverview(supabase, params.schoolId),
      lesson
        ? schoolTheoryLesson(supabase, params.schoolId, lesson)
        : Promise.resolve(null),
    ]);
    return data({ overview, lesson, steps }, { headers });
  } catch (error) {
    if ((error as { code?: string }).code === "42501") {
      return data(null, { headers });
    }
    throw error;
  }
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <FrameError error={error} />;
}

export default function SchoolTheory({ loaderData }: Route.ComponentProps) {
  if (!loaderData) return null;
  const { overview, lesson, steps } = loaderData;
  const title = overview.find((r) => r.level_id === lesson)?.title;
  return (
    <>
      <PageHeader
        title="Theory"
        description="Your current students in the theory course. Learners can redo a lesson to beat their score: best is their top score, first go is how they did the first time."
      />
      {lesson && steps && title ? (
        <TheoryLessonSteps title={title} rows={steps} />
      ) : (
        <TheoryOverview rows={overview} />
      )}
    </>
  );
}
