/**
 * `/console/schools/:schoolId/activity` (owner, 2026-11-30): the school's
 * whole audit trail for DriveRush staff, as its owner sees it (who did what,
 * filtered by what, branch and who). Read only. The events stream in behind
 * their rows, as on the dashboard (owner, 2026-12-05).
 */
import {
  data,
  type ShouldRevalidateFunctionArgs,
  useSearchParams,
} from "react-router";

import { Section } from "~/components/console/shell";
import {
  ACTIVITY_KEYS,
  StreamedActivity,
} from "~/components/school/activity-list";
import {
  ACTIVITY_PAGE_SIZE,
  type AuditAction,
  listSchoolActivity,
} from "~/database/schools/activity";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { expectedActivity } from "~/lib/school/activity";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { activityParams } from "~/schemas/school";

import type { Route } from "./+types/school-activity";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const p = activityParams(url.searchParams);
  const list = stream(
    listSchoolActivity(supabase, params.schoolId, {
      action: p.what as AuditAction | null,
      branchId: p.branch,
      actorId: p.who,
      page: p.page,
    }).then((read) => ({ ...read, page: Math.min(p.page, read.pages) })),
  );
  return data({ list }, { headers });
}

export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.href === nextUrl.href)
    return defaultShouldRevalidate;
  return ACTIVITY_KEYS.some(
    (key) => currentUrl.searchParams.get(key) !== nextUrl.searchParams.get(key),
  );
}

export default function ConsoleSchoolActivity({
  loaderData,
}: Route.ComponentProps) {
  const d = useSchool();
  const [search] = useSearchParams();
  const p = activityParams(search);
  if ("gated" in loaderData) return null;
  return (
    <Section
      title="Activity"
      description="Who did what in this school, newest first. Read only."
    >
      <StreamedActivity
        seen="console-school-activity"
        expected={expectedActivity(d.students, p, ACTIVITY_PAGE_SIZE)}
        list={loaderData.list}
        branches={d.branches}
        people={d.team.map((m) => ({
          id: m.user_id,
          name: m.full_name ?? m.email,
        }))}
        path={`/console/schools/${d.school.id}/activity`}
        empty="Nothing yet. Every change in the school shows here."
      />
    </Section>
  );
}
