/**
 * `/console/schools/:schoolId/branches`: one row per branch with its
 * counts (`BranchList`, the same list the owner sees). Staff help a school
 * set up: "Add branch" and each row's "Edit" open the owner's own modals
 * over this list. Above it, the branches side by side with their money
 * (`BranchCompare`, owner 2026-12-03), as the owner sees them.
 */
import {
  data,
  Link,
  Outlet,
  type ShouldRevalidateFunctionArgs,
} from "react-router";

import { Icon } from "~/components/brand/icon";
import { PlusIcon } from "~/components/brand/icons";
import { Section } from "~/components/console/shell";
import { BranchCompare } from "~/components/school/branch-compare";
import { BranchList } from "~/components/school/branch-list";
import { Button } from "~/components/ui/button";
import { getBranchCompare } from "~/database/schools/reports";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { useSchool, useSchoolPath } from "~/lib/school/use-school";

import type { Route } from "./+types/school-branches";

export async function loader({ request, params }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  return data(
    { compare: await getBranchCompare(supabase, params.schoolId) },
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
  const { branches } = useSchool();
  const path = useSchoolPath();
  const none = branches.length === 0;
  const compare = "gated" in loaderData ? [] : loaderData.compare;
  return (
    <>
      {compare.length > 0 ? <BranchCompare rows={compare} /> : null}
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
