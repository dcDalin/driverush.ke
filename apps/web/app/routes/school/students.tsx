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
import { Icon } from "@workspace/ui/components/icons/icon";
import { DownloadIcon, PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/ui/tabs";
import * as React from "react";
import {
  data,
  Link,
  Outlet,
  type ShouldRevalidateFunctionArgs,
  useLocation,
} from "react-router";

import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { PaginationBar } from "~/components/list/pagination-bar";
import {
  RosterFilters,
  RosterList,
  RosterSkeleton,
} from "~/components/school/roster";
import { StudentsPanel } from "~/components/school/students-panel";
import {
  listSchoolRoster,
  ROSTER_PAGE_SIZE,
} from "~/database/schools/progress";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { plural } from "~/lib/progress/format";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { linkIsCurrent } from "~/lib/school/student-filters";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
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
  const filtered = Boolean(
    p.q || p.branch || p.show !== "all" || p.when !== "current",
  );
  // The roster streams in behind its rows (owner, 2026-12-05); the frame
  // (the dashboard's own read, `useSchool`) says how many in the plain
  // view. A read refused (not this school's) shows nothing, as before.
  const roster = stream(
    listSchoolRoster(supabase, params.schoolId, {
      branchId: p.branch,
      search: p.q,
      filter: p.show,
      sort: p.sort,
      when: p.when,
      page: p.page,
    }).then(
      (read) => ({ ...read, page: Math.min(p.page, read.pages), filtered }),
      (error: unknown) => {
        if ((error as { code?: string }).code === "42501") return null;
        throw error;
      },
    ),
  );
  return data({ roster, filtered, page: p.page }, { headers });
}

type Roster = Awaited<ReturnType<typeof listSchoolRoster>> & {
  page: number;
  filtered: boolean;
};

/**
 * The rosters read this visit, by address: a filter or the tab come back
 * to draws its last answer at once while the fresh one streams. In memory
 * only (students' names never go to the phone's storage), browser only.
 */
const seen = new Map<string, Roster>();

function Remember({ at, roster }: { at: string; roster: Roster }) {
  React.useEffect(() => {
    seen.set(at, roster);
  }, [at, roster]);
  return null;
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
  const hasBranch = d.branches.some((b) => b.is_active);
  // No students before the school takes payments (owner, 2026-12-11): a
  // bank DriveRush approved, and the deal in force accepted by the owner.
  const takesPayments = Boolean(d.passInfo?.ready);
  const canAdd = hasBranch && Boolean(d.passInfo?.takes_students);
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
      {canAdd ? null : !hasBranch ? (
        <p className="m-0 text-[14px] text-ink-3">
          Add a branch first, then add students to it.
        </p>
      ) : takesPayments ? (
        <p className="m-0 flex flex-wrap items-center gap-x-2 text-[14px] text-ink-3">
          You can add students once{" "}
          {d.role === "owner" ? "you accept" : "your school's owner accepts"}{" "}
          the agreement with DriveRush.
          {d.role === "owner" ? (
            <Button asChild variant="link" size="sm" className="h-auto p-0">
              <Link to={schoolPath(d.school.id, "agreement")}>
                Read and accept
              </Link>
            </Button>
          ) : null}
        </p>
      ) : (
        <p className="m-0 flex flex-wrap items-center gap-x-2 text-[14px] text-ink-3">
          You can add students once DriveRush has approved your bank.
          {d.canManage ? (
            <Button asChild variant="link" size="sm" className="h-auto p-0">
              <Link to={schoolPath(d.school.id, "passes")}>
                {d.passInfo?.pending_bank_label
                  ? "Sent: DriveRush is checking it"
                  : "Send your bank"}
              </Link>
            </Button>
          ) : null}
        </p>
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="progress">Progress</TabsTrigger>
          <TabsTrigger value="manage">Invites and passes</TabsTrigger>
        </TabsList>
        <TabsContent value="progress" className="flex flex-col gap-3">
          {loaderData ? (
            <RosterTab
              loaderData={loaderData}
              branchNames={branchNames}
              csv={csv}
            />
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

/**
 * The Progress tab: the filters at once, the roster streamed behind as many
 * rows as it will hold (the plain view's count is the dashboard's current
 * joined students, `linkIsCurrent`), or this visit's last answer.
 */
function RosterTab({
  loaderData,
  branchNames,
  csv,
}: {
  loaderData: NonNullable<Route.ComponentProps["loaderData"]>;
  branchNames: Map<string, string>;
  csv: string;
}) {
  const d = useSchool();
  const { pathname, search } = useLocation();
  const at = pathname + search;
  const known = seen.get(at);
  const { filtered, page } = loaderData;
  // Joined (anything but a waiting invite: the dashboard calls an ended
  // pass "ended") and current as the database says: until 30 days after
  // the pass ended (`linkIsCurrent` on an active link).
  const expected = filtered
    ? null
    : d.students.filter(
        (s) =>
          s.status !== "pending" && linkIsCurrent({ ...s, status: "active" }),
      ).length;
  const rows =
    expected === null
      ? 5
      : Math.max(
          0,
          Math.min(ROSTER_PAGE_SIZE, expected - (page - 1) * ROSTER_PAGE_SIZE),
        );
  const bottom = (total: number, at: number) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <PaginationBar
        page={at}
        pageSize={ROSTER_PAGE_SIZE}
        totalCount={total}
        noun={["student", "students"]}
      />
      {total > 0 ? (
        <Button asChild variant="paper" size="sm">
          {/* A file, not a page: the browser downloads it. */}
          <a href={csv} download>
            <Icon icon={DownloadIcon} size={16} />
            Download CSV
          </a>
        </Button>
      ) : null}
    </div>
  );
  const drawn = (roster: Roster) => (
    <>
      <RosterList
        schoolId={d.school.id}
        students={roster.students}
        branchNames={branchNames}
        filtered={roster.filtered}
      />
      {bottom(roster.total, roster.page)}
    </>
  );
  return (
    <>
      <RosterFilters
        summary={
          <Streamed
            resolve={loaderData.roster}
            fallback={
              expected !== null ? (
                plural(expected, "student")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(roster) => (roster ? plural(roster.total, "student") : null)}
          </Streamed>
        }
        branches={d.branches}
        assignedBranchIds={d.assignedBranchIds}
      />
      <Streamed
        resolve={loaderData.roster}
        fallback={
          known ? (
            drawn(known)
          ) : rows === 0 ? (
            <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
              No student has joined yet. Add your class by email; each one shows
              here once they pay their pass.
            </p>
          ) : (
            <>
              <RosterSkeleton rows={rows} />
              {expected !== null ? bottom(expected, page) : null}
            </>
          )
        }
      >
        {(roster) =>
          roster ? (
            <>
              <Remember at={at} roster={roster} />
              {drawn(roster)}
            </>
          ) : null
        }
      </Streamed>
    </>
  );
}
