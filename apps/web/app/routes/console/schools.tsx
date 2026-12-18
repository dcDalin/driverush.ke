/**
 * `/console/schools`: every school, a page at a time. Search by name, short
 * name or owner's email; filter by status, livery and sponsorship (all in
 * the address). Each row opens the school's own page. "New school" is a
 * modal route over this list (`schools/new`), drawn through the `<Outlet />`.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton, SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import { data, Link, Outlet, useLocation } from "react-router";

import { SchoolFilters, SchoolList } from "~/components/console/school-list";
import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { PaginationBar } from "~/components/list/pagination-bar";
import {
  CONSOLE_PAGE_SIZE,
  type ConsoleSchoolRow,
  countConsoleSchools,
  listConsoleSchools,
} from "~/database/console/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { plural } from "~/lib/progress/format";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";
import { SchoolFiltersSchema } from "~/schemas/console";

import type { Route } from "./+types/schools";

export function meta() {
  return [
    { title: "Schools | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = consoleGateOf(router);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const filters = SchoolFiltersSchema.parse(
    Object.fromEntries(url.searchParams),
  );
  // The quick counts hold the page; the schools stream in behind as many
  // rows as they say (owner, 2026-12-05).
  const list = stream(
    listConsoleSchools(supabase, {
      search: filters.q,
      status: filters.status,
      livery: filters.livery,
      sponsoring: filters.sponsoring,
      page: filters.page,
    }).then((read) => ({ ...read, page: Math.min(filters.page, read.pages) })),
  );
  const counts = await countConsoleSchools(supabase);
  return data(
    { list, rows: expectedRows(counts, filters), page: filters.page },
    { headers },
  );
}

/**
 * How many schools this page will list, when the counts say: every school,
 * those setting up, the active ones or those sponsoring, with no other
 * filter. Otherwise a full page.
 */
function expectedRows(
  counts: Awaited<ReturnType<typeof countConsoleSchools>>,
  f: ReturnType<typeof SchoolFiltersSchema.parse>,
) {
  const plain = !f.q && f.livery === "any";
  const total = !plain
    ? null
    : f.status === "any" && f.sponsoring === "any"
      ? counts.total
      : f.status === "setup" && f.sponsoring === "any"
        ? counts.setup
        : f.status === "active" && f.sponsoring === "any"
          ? counts.active
          : f.status === "any" && f.sponsoring === "yes"
            ? counts.sponsoring
            : null;
  if (total === null) return { rows: CONSOLE_PAGE_SIZE, total: null };
  return {
    rows: Math.max(
      0,
      Math.min(CONSOLE_PAGE_SIZE, total - (f.page - 1) * CONSOLE_PAGE_SIZE),
    ),
    total,
  };
}

type SchoolsPage = Awaited<ReturnType<typeof listConsoleSchools>> & {
  page: number;
};

/** A school as a waiting row is drawn: typical words. */
const standIn = (i: number): ConsoleSchoolRow =>
  ({
    id: String(i),
    name: "Top Driving School",
    slug: "a-driving-school",
    status: "active",
    livery: "live",
    sponsoring: false,
    owner_email: "owner.name@gmail.com",
    invited_owner_email: null,
    branches: 3,
    admins: 2,
    students: 40,
  }) as unknown as ConsoleSchoolRow;

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

function Schools({ list }: { list: SchoolsPage }) {
  return (
    <>
      <SchoolList schools={list.schools} />
      <PaginationBar
        page={list.page}
        pageSize={CONSOLE_PAGE_SIZE}
        totalCount={list.total}
        noun={["school", "schools"]}
      />
    </>
  );
}

export default function ConsoleSchools({ loaderData }: Route.ComponentProps) {
  const { search } = useLocation();
  const known = useSeen<SchoolsPage>("console-schools");
  if ("gated" in loaderData) return null;
  const expected = loaderData.rows;
  return (
    <>
      <PageHeader
        title="Schools"
        description="Create a school, set it up, hand it to its owner. A row opens the school."
        actions={
          <Button asChild variant="rush">
            <Link to={`/console/schools/new${search}`} preventScrollReset>
              <Icon icon={PlusIcon} size={18} />
              New school
            </Link>
          </Button>
        }
      />
      <SchoolFilters
        summary={
          <Streamed
            resolve={loaderData.list}
            fallback={
              expected.total !== null ? (
                plural(expected.total, "school")
              ) : known ? (
                plural(known.total, "school")
              ) : (
                <Skeleton className="inline-block h-3 w-16 rounded-full align-middle" />
              )
            }
            error={null}
          >
            {(read) => plural(read.total, "school")}
          </Streamed>
        }
      />
      <Streamed
        resolve={loaderData.list}
        fallback={
          known ? (
            <Schools list={known} />
          ) : (
            <SkeletonGhost label="Loading schools" className="contents">
              <SchoolList
                schools={Array.from({ length: expected.rows }, (_, i) =>
                  standIn(i),
                )}
              />
              {expected.total !== null ? (
                <PaginationBar
                  page={loaderData.page}
                  pageSize={CONSOLE_PAGE_SIZE}
                  totalCount={expected.total}
                  noun={["school", "schools"]}
                />
              ) : null}
            </SkeletonGhost>
          )
        }
      >
        {(read) => (
          <>
            <Seen name="console-schools" value={read} />
            <Schools list={read} />
          </>
        )}
      </Streamed>
      <Outlet />
    </>
  );
}
