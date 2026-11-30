/**
 * `/school/:schoolId/activity` (owner, 2026-11-30): who did what in the
 * school, newest first. The owner sees everything, with a filter for who;
 * an admin sees what they did themselves (a student's whole history is on
 * their page). Filters and the page live in the address (`ActivityList`).
 */
import { data, type ShouldRevalidateFunctionArgs } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { ACTIVITY_KEYS, ActivityList } from "~/components/school/activity-list";
import {
  type AuditAction,
  listSchoolActivity,
} from "~/database/schools/activity";
import { getRequestClient } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { activityParams } from "~/schemas/school";

import type { Route } from "./+types/activity";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  // The frame draws "sign in" and "not a member"; this page has nothing.
  if (!caller.signedIn) return data(null, { headers });
  const p = activityParams(url.searchParams);
  try {
    const list = await listSchoolActivity(supabase, params.schoolId, {
      action: p.what as AuditAction | null,
      branchId: p.branch,
      actorId: p.who,
      page: p.page,
    });
    return data({ ...list, page: Math.min(p.page, list.pages) }, { headers });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "42501" || code === "22023") return data(null, { headers });
    throw error;
  }
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

/** Only its own filters re-read the list (a tab switch reads nothing). */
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

export default function SchoolActivity({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  const everything = d.canManage;
  const people = everything
    ? d.team.map((m) => ({
        id: m.user_id,
        name: m.full_name ?? m.email,
      }))
    : undefined;
  return (
    <>
      <PageHeader
        title="Activity"
        description={
          everything
            ? "Everything done in the school: students added, moved and released, who joined and paid, team and branch changes."
            : "What you have done in the school. A student's whole history is on their page."
        }
      />
      {loaderData ? (
        <ActivityList
          events={loaderData.events}
          total={loaderData.total}
          page={loaderData.page}
          branches={d.branches}
          people={people}
          path={schoolPath(d.school.id, "activity")}
          empty={
            everything
              ? "Nothing yet. Every change in the school shows here."
              : "Nothing yet. What you do in the school shows here."
          }
        />
      ) : null}
    </>
  );
}
