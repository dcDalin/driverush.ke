/**
 * `/school/:schoolId/activity` (owner, 2026-11-30): who did what in the
 * school, newest first. The owner sees everything, with a filter for who;
 * an admin sees what they did themselves (a student's whole history is on
 * their page). Filters and the page live in the address (`ActivityList`).
 */
import { data, type ShouldRevalidateFunctionArgs } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  ACTIVITY_KEYS,
  ACTIVITY_SECTION,
  ActivityFilters,
  ActivityRows,
  ActivityRowsSkeleton,
} from "~/components/school/activity-list";
import { Skeleton } from "~/components/ui/skeleton";
import {
  type AuditAction,
  listSchoolActivity,
} from "~/database/schools/activity";
import { getRequestClient } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { plural } from "~/lib/progress/format";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { type Settled, stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";
import { activityParams } from "~/schemas/school";

import type { Route } from "./+types/activity";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  if (!caller.signedIn) return data(null, { headers });
  const p = activityParams(url.searchParams);
  // The events stream in behind their rows (owner, 2026-12-05); the
  // filters come with the frame (the dashboard's branches and team). A read
  // refused (not this school's) shows nothing, as before.
  const list = stream(
    listSchoolActivity(supabase, params.schoolId, {
      action: p.what as AuditAction | null,
      branchId: p.branch,
      actorId: p.who,
      page: p.page,
    }).then(
      (read) => ({ ...read, page: Math.min(p.page, read.pages) }),
      (error: unknown) => {
        const code = (error as { code?: string }).code;
        if (code === "42501" || code === "22023") return null;
        throw error;
      },
    ),
  );
  return data({ list }, { headers });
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
        <ActivityBody
          list={loaderData.list}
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

type List = NonNullable<
  Awaited<ReturnType<typeof listSchoolActivity>> & { page: number }
>;

/** The filters at once; the events streamed behind their rows. */
function ActivityBody({
  list,
  branches,
  people,
  path,
  empty,
}: {
  list: Promise<Settled<List | null>>;
  branches: { id: string; name: string }[];
  people?: { id: string; name: string }[];
  path: string;
  empty: string;
}) {
  const known = useSeen<List>("school-activity");
  const rows = (read: List) => (
    <ActivityRows
      events={read.events}
      total={read.total}
      page={read.page}
      branches={branches}
      path={path}
      empty={empty}
    />
  );
  return (
    <section className={ACTIVITY_SECTION}>
      <h2 className="sr-only">Activity</h2>
      <ActivityFilters
        branches={branches}
        people={people}
        summary={
          <Streamed
            resolve={list}
            fallback={
              known ? (
                plural(known.total, "event")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(read) => (read ? plural(read.total, "event") : null)}
          </Streamed>
        }
      />
      <Streamed
        resolve={list}
        fallback={known ? rows(known) : <ActivityRowsSkeleton rows={8} />}
      >
        {(read) =>
          read ? (
            <>
              <Seen name="school-activity" value={read} />
              {rows(read)}
            </>
          ) : null
        }
      </Streamed>
    </section>
  );
}
