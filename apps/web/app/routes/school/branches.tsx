/**
 * `/school/:schoolId/branches`: every branch with its admins and
 * students (`BranchList`, the same list DriveRush staff see), searched and
 * filtered open or closed; rename or move a branch, close or reopen it in
 * its own modal. "Add branch" is a modal route over the list
 * (`branches/add`). An admin reads it, with nothing to change (owner,
 * 2026-11-30). Above the list, the branches side by side (owner,
 * 2026-12-03; `BranchCompare`, sorted by `?bsort=`): learning for everyone
 * who runs the school, money for the owner. The figures stream in behind
 * a table of the same rows (owner, 2026-12-05): the branch list is the
 * frame's and draws at once.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  data,
  Link,
  Outlet,
  type ShouldRevalidateFunctionArgs,
} from "react-router";

import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  BranchCompare,
  BranchCompareSkeleton,
} from "~/components/school/branch-compare";
import { BranchList } from "~/components/school/branch-list";
import { FrameError } from "~/components/school/frame-error";
import {
  type BranchCompareRow,
  getBranchCompare,
} from "~/database/schools/reports";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { schoolAction } from "~/lib/school/action.server";
import { comparedBranches } from "~/lib/school/branch-sort";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/branches";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  // The frame draws "sign in" and "not a member"; this page has nothing.
  if (!caller.signedIn) return data(null, { headers });
  // Refused (not this school's): the page shows no table, as before.
  const compare = stream(
    getBranchCompare(supabase, params.schoolId).catch((error: unknown) => {
      if ((error as { code?: string }).code === "42501") return null;
      throw error;
    }),
  );
  return data({ compare }, { headers });
}

/** Sorting the table changes only `?bsort=`: nothing to read again. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (!formMethod && currentUrl.pathname === nextUrl.pathname) return false;
  return defaultShouldRevalidate;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <FrameError error={error} />;
}

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function SchoolBranches({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  const known = useSeen<BranchCompareRow[]>("branch-compare");
  const expected = comparedBranches(
    d.branches,
    d.students.map((s) => s.branchId),
  );
  return (
    <>
      <PageHeader
        title="Branches"
        description="Students and admins belong to a branch. A closed branch keeps its history but takes no new students."
        actions={
          d.canManage ? (
            <Button asChild variant="rush">
              <Link
                to={schoolPath(d.school.id, "branches/add")}
                preventScrollReset
              >
                <Icon icon={PlusIcon} size={18} />
                Add branch
              </Link>
            </Button>
          ) : null
        }
      />
      {loaderData ? (
        <Streamed
          resolve={loaderData.compare}
          fallback={
            known ? (
              <BranchCompare rows={known} />
            ) : expected.length > 0 ? (
              <BranchCompareSkeleton branches={expected} money={d.canManage} />
            ) : null
          }
        >
          {(rows) =>
            rows && rows.length > 0 ? (
              <>
                <Seen name="branch-compare" value={rows} />
                <BranchCompare rows={rows} />
              </>
            ) : null
          }
        </Streamed>
      ) : null}
      <section className="flex flex-col gap-4">
        {/* Said when the table is above it; known from the frame. */}
        <h2
          className={
            expected.length > 0
              ? "m-0 font-display text-[19px] leading-tight font-semibold tracking-tight text-ink"
              : "sr-only"
          }
        >
          Every branch
        </h2>
        {d.branches.length === 0 ? (
          <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-10 text-center text-[14px] text-ink-3">
            {d.canManage
              ? "No branch yet. Add your first one, then add students to it."
              : "No branch yet. The school's owner adds them."}
          </p>
        ) : (
          <BranchList
            students={{ branch: "sbranch", status: "sstatus" }}
            readOnly={!d.canManage}
          />
        )}
      </section>
      <Outlet />
    </>
  );
}
