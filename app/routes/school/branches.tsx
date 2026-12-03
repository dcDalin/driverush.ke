/**
 * `/school/:schoolId/branches`: every branch with its admins and
 * students (`BranchList`, the same list DriveRush staff see), searched and
 * filtered open or closed; rename or move a branch, close or reopen it in
 * its own modal. "Add branch" is a modal route over the list
 * (`branches/add`). An admin reads it, with nothing to change (owner,
 * 2026-11-30). Above the list, the branches side by side (owner,
 * 2026-12-03; `BranchCompare`, sorted by `?bsort=`): learning for everyone
 * who runs the school, money for the owner.
 */
import {
  data,
  Link,
  Outlet,
  type ShouldRevalidateFunctionArgs,
} from "react-router";

import { Icon } from "~/components/brand/icon";
import { PlusIcon } from "~/components/brand/icons";
import { PageHeader } from "~/components/console/shell";
import { BranchCompare } from "~/components/school/branch-compare";
import { BranchList } from "~/components/school/branch-list";
import { FrameError } from "~/components/school/frame-error";
import { Button } from "~/components/ui/button";
import { getBranchCompare } from "~/database/schools/reports";
import { getRequestClient, requireUser } from "~/lib/auth/require.server";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/branches";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  // The frame draws "sign in" and "not a member"; this page has nothing.
  if (!caller.signedIn) return data(null, { headers });
  try {
    return data(
      { compare: await getBranchCompare(supabase, params.schoolId) },
      { headers },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "42501") {
      return data(null, { headers });
    }
    throw error;
  }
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
      {loaderData && loaderData.compare.length > 0 ? (
        <BranchCompare rows={loaderData.compare} />
      ) : null}
      <section className="flex flex-col gap-4">
        <h2
          className={
            loaderData?.compare.length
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
