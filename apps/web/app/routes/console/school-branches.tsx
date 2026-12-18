/**
 * `/console/schools/:schoolId/branches`: one row per branch with its
 * counts (`BranchList`, the same list the owner sees). Staff help a school
 * set up: "Add branch" and each row's "Edit" open the owner's own modals
 * over this list. Above it, the branches side by side with their money
 * (`BranchCompare`, owner 2026-12-03), as the owner sees them; its figures
 * stream in behind a table of the same rows (owner, 2026-12-05).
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

import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  BranchCompare,
  BranchCompareSkeleton,
} from "~/components/school/branch-compare";
import { BranchList } from "~/components/school/branch-list";
import {
  type BranchCompareRow,
  getBranchCompare,
} from "~/database/schools/reports";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { comparedBranches } from "~/lib/school/branch-sort";
import { useSchool, useSchoolPath } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/school-branches";

export async function loader({ request, params }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  return data(
    { compare: stream(getBranchCompare(supabase, params.schoolId)) },
    { headers },
  );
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

export default function SchoolBranches({ loaderData }: Route.ComponentProps) {
  const { branches, students } = useSchool();
  const path = useSchoolPath();
  const known = useSeen<BranchCompareRow[]>("console-branch-compare");
  const none = branches.length === 0;
  const expected = comparedBranches(
    branches,
    students.map((s) => s.branchId),
  );
  return (
    <>
      {"gated" in loaderData ? null : (
        <Streamed
          resolve={loaderData.compare}
          fallback={
            known ? (
              <BranchCompare rows={known} />
            ) : expected.length > 0 ? (
              <BranchCompareSkeleton branches={expected} money />
            ) : null
          }
        >
          {(rows) =>
            rows.length > 0 ? (
              <>
                <Seen name="console-branch-compare" value={rows} />
                <BranchCompare rows={rows} />
              </>
            ) : null
          }
        </Streamed>
      )}
      <Section
        title="Branches"
        description={
          none
            ? "Students and admins belong to a branch. Add them for the school, or leave them to its owner."
            : "Students and admins belong to a branch. Add and change them for the school; its owner can too."
        }
        actions={
          <Button asChild variant="rush" size="sm">
            <Link to={path("branches/add")} preventScrollReset>
              <Icon icon={PlusIcon} size={16} />
              Add branch
            </Link>
          </Button>
        }
      >
        {none ? (
          <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-8 text-center text-[14px] text-ink-3">
            No branch yet.
          </p>
        ) : (
          <BranchList students={{ branch: "ibranch", status: "istatus" }} />
        )}
        <Outlet />
      </Section>
    </>
  );
}
