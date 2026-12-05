/**
 * `/console/schools/:schoolId/theory` (owner, 2026-12-03): the school's
 * Theory page, for DriveRush staff (read only, as everything about a
 * school's students is in the console).
 */
import { data } from "react-router";

import { StreamedTheory } from "~/components/school/theory-board";
import {
  schoolTheoryLesson,
  schoolTheoryOverview,
} from "~/database/schools/theory";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/school-theory";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const lesson = url.searchParams.get("lesson");
  // The class's numbers stream in behind the course's tables (owner,
  // 2026-12-05).
  const read = stream(
    Promise.all([
      schoolTheoryOverview(supabase, params.schoolId),
      lesson
        ? schoolTheoryLesson(supabase, params.schoolId, lesson)
        : Promise.resolve(null),
    ]).then(([overview, steps]) => ({ overview, steps })),
  );
  return data({ lesson, read }, { headers });
}

export default function ConsoleSchoolTheory({
  loaderData,
}: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  return (
    <StreamedTheory
      seen="console-school-theory"
      lesson={loaderData.lesson}
      read={loaderData.read}
    />
  );
}
