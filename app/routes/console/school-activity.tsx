/**
 * `/console/schools/:schoolId/activity` (owner, 2026-11-30): the school's
 * whole audit trail for DriveRush staff, as its owner sees it (who did what,
 * filtered by what, branch and who). Read only.
 */
import { data, type ShouldRevalidateFunctionArgs } from "react-router";

import { Section } from "~/components/console/shell";
import { ACTIVITY_KEYS, ActivityList } from "~/components/school/activity-list";
import {
  type AuditAction,
  listSchoolActivity,
} from "~/database/schools/activity";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { useSchool } from "~/lib/school/use-school";
import { activityParams } from "~/schemas/school";

import type { Route } from "./+types/school-activity";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const p = activityParams(url.searchParams);
  const list = await listSchoolActivity(supabase, params.schoolId, {
    action: p.what as AuditAction | null,
    branchId: p.branch,
    actorId: p.who,
    page: p.page,
  });
  return data({ ...list, page: Math.min(p.page, list.pages) }, { headers });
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
  if ("gated" in loaderData) return null;
  return (
    <Section
      title="Activity"
      description="Who did what in this school, newest first. Read only."
    >
      <ActivityList
        events={loaderData.events}
        total={loaderData.total}
        page={loaderData.page}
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
