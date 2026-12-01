/**
 * `/school/:schoolId/students`: the school's students in two tabs (`?tab=`).
 * Progress (the default) is the roster: every student who joined, in the
 * branches the person works in, with readiness, time and who needs help, a
 * page at a time (`school_roster`; search, show, branch, sort and page in
 * the address), each row opening the student's page, and a CSV of it all.
 * Manage is everyone added, invites included, with their changes. "Add
 * student" (`students/add`) and each change to a student
 * (`students/:linkId/move|release|withdraw`) are modal routes over the list,
 * drawn through the `<Outlet />`.
 */
import {
  data,
  Link,
  Outlet,
  type ShouldRevalidateFunctionArgs,
  useLocation,
} from "react-router";

import { Icon } from "~/components/brand/icon";
import { DownloadIcon, PlusIcon } from "~/components/brand/icons";
import { PageHeader } from "~/components/console/shell";
import { PaginationBar } from "~/components/list/pagination-bar";
import { RosterFilters, RosterList } from "~/components/school/roster";
import { StudentsPanel } from "~/components/school/students-panel";
import { Button } from "~/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import {
  listSchoolRoster,
  ROSTER_PAGE_SIZE,
} from "~/database/schools/progress";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { useTabParam } from "~/lib/ui/use-tab-param";
import { rosterParams } from "~/schemas/school";

import type { Route } from "./+types/students";

const TABS = ["progress", "manage"] as const;
const ROSTER_KEYS = ["q", "show", "sort", "branch", "when", "page"] as const;

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  // The frame draws "sign in" and "not a member"; this page has nothing.
  if (!caller.signedIn) return data(null, { headers });
  const p = rosterParams(url.searchParams);
  try {
    const roster = await listSchoolRoster(supabase, params.schoolId, {
      branchId: p.branch,
      search: p.q,
      filter: p.show,
      sort: p.sort,
      when: p.when,
      page: p.page,
    });
    return data(
      {
        ...roster,
        page: Math.min(p.page, roster.pages),
        filtered: Boolean(
          p.q || p.branch || p.show !== "all" || p.when !== "current",
        ),
      },
      { headers },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "42501")
      return data(null, { headers });
    throw error;
  }
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

/**
 * The roster reads again when its own params change, after a change is
 * saved, or on a live update; not for the Manage tab's filters, a tab
 * switch or a modal opening over the list.
 */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.href === nextUrl.href)
    return defaultShouldRevalidate;
  return ROSTER_KEYS.some(
    (key) => currentUrl.searchParams.get(key) !== nextUrl.searchParams.get(key),
  );
}

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function SchoolStudents({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  const { search } = useLocation();
  // A link with the invites list's own filters (`?sstatus=` from the
  // overview, an old bookmark) opens that tab.
  const forManage = /[?&](sq|sbranch|sstatus|spage)=/.test(search);
  const [tab, setTab] = useTabParam(TABS, forManage ? "manage" : "progress");
  // Adding opens over the invites list, where the new invite shows at once.
  const addSearch = (() => {
    const next = new URLSearchParams(search);
    next.set("tab", "manage");
    return `?${next.toString()}`;
  })();
  // Every member works in every branch (owner, 2026-11-30).
  const canAdd = d.branches.some((b) => b.is_active);
  const branchNames = new Map(d.branches.map((b) => [b.id, b.name]));
  const csv = `${schoolPath(d.school.id, "students.csv")}${search}`;
  return (
    <>
      <PageHeader
        title="Students"
        description="How each student's practice is going, and everyone you have added. A student shows here once they pay their pass with you."
        actions={
          canAdd ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="paper">
                <Link
                  to={`${schoolPath(d.school.id, "students/add-many")}${addSearch}`}
                  preventScrollReset
                >
                  Add many
                </Link>
              </Button>
              <Button asChild variant="rush">
                <Link
                  to={`${schoolPath(d.school.id, "students/add")}${addSearch}`}
                  preventScrollReset
                >
                  <Icon icon={PlusIcon} size={18} />
                  Add student
                </Link>
              </Button>
            </div>
          ) : null
        }
      />
      {canAdd ? null : (
        <p className="m-0 text-[14px] text-ink-3">
          Add a branch first, then add students to it.
        </p>
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="progress">Progress</TabsTrigger>
          <TabsTrigger value="manage">Invites and passes</TabsTrigger>
        </TabsList>
        <TabsContent value="progress" className="flex flex-col gap-3">
          {loaderData ? (
            <>
              <RosterFilters
                total={loaderData.total}
                branches={d.branches}
                assignedBranchIds={d.assignedBranchIds}
              />
              <RosterList
                schoolId={d.school.id}
                students={loaderData.students}
                branchNames={branchNames}
                filtered={loaderData.filtered}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <PaginationBar
                  page={loaderData.page}
                  pageSize={ROSTER_PAGE_SIZE}
                  totalCount={loaderData.total}
                  noun={["student", "students"]}
                />
                {loaderData.total > 0 ? (
                  <Button asChild variant="paper" size="sm">
                    {/* A file, not a page: the browser downloads it. */}
                    <a href={csv} download>
                      <Icon icon={DownloadIcon} size={16} />
                      Download CSV
                    </a>
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </TabsContent>
        <TabsContent value="manage">
          <StudentsPanel
            schoolId={d.school.id}
            students={d.students}
            branches={d.branches}
            assignedBranchIds={d.assignedBranchIds}
          />
        </TabsContent>
      </Tabs>
      <Outlet />
    </>
  );
}
