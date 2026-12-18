/**
 * `/school/:schoolId/team`: the owner, the admins and the invites
 * not yet taken up, searched and filtered by branch and role (`TeamList`,
 * the same list DriveRush staff see); change an admin's branches, remove
 * them, email an invite again. "Add admin" is a modal route over the list
 * (`team/add`). At most 50. An admin reads it (who runs the school, and
 * each admin's branch) with nothing to change (owner, 2026-11-30).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Link, Outlet } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { TeamList } from "~/components/school/team-list";
import { requireUser } from "~/lib/auth/require.server";
import { schoolAction } from "~/lib/school/action.server";
import { adminCount, MAX_ADMINS } from "~/lib/school/admins";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/team";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function SchoolTeam() {
  const d = useSchool();
  const canAdd =
    d.canManage &&
    d.branches.length > 0 &&
    adminCount(d.team, d.invites) < MAX_ADMINS;
  return (
    <>
      <PageHeader
        title="Team"
        description={
          d.canManage
            ? "Admins run every branch: they add students and follow their progress. Each starts on the branch you give them. Everyone you add is emailed an invite to accept."
            : "Who runs the school. Each admin works in every branch; their own branch is where they start."
        }
        actions={
          canAdd ? (
            <Button asChild variant="rush">
              <Link to={schoolPath(d.school.id, "team/add")} preventScrollReset>
                <Icon icon={PlusIcon} size={18} />
                Add admin
              </Link>
            </Button>
          ) : null
        }
      />
      <section className="flex flex-col gap-4">
        <h2 className="sr-only">Team</h2>
        <TeamList
          emailAgain={d.canManage}
          readOnly={!d.canManage}
          empty="Just you so far."
        />
      </section>
      <Outlet />
    </>
  );
}
