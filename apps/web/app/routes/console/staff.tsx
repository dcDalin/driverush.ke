/**
 * `/console/staff`: who holds a DriveRush staff role (su only). Revoke from
 * a row; "Add staff" is a modal route over the list (`staff/grant`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { data, Link, Outlet } from "react-router";

import { StaffList } from "~/components/console/console-panels";
import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { NothingHere } from "~/components/school/signed-out";
import { listStaffRoles, staffEmails } from "~/database/console/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/staff";

export function meta() {
  return [
    { title: "Staff | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, context: router }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = consoleGateOf(router);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  if (!gate.su) return data({ su: false as const }, { headers });
  const roles = await listStaffRoles(supabase);
  return data(
    {
      su: true as const,
      me: gate.staff.caller.userId,
      // Who holds which role holds the page (one quick read); their emails
      // stream in behind those rows (owner, 2026-12-05).
      roles,
      staff: stream(
        staffEmails(
          supabase,
          roles.map((r) => r.userId),
        ).then((emailOf) =>
          roles.map((r) => ({ ...r, email: emailOf.get(r.userId) ?? null })),
        ),
      ),
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function ConsoleStaff({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (!loaderData.su) {
    return (
      <NothingHere
        title="Su only"
        body="Only a DriveRush su can see and change who is staff."
      />
    );
  }
  return (
    <>
      <PageHeader
        title="Staff"
        description="People with a DriveRush role. An admin runs schools and payments; a su also decides who is staff."
        actions={
          <Button asChild variant="rush">
            <Link to="/console/staff/grant" preventScrollReset>
              <Icon icon={PlusIcon} size={18} />
              Add staff
            </Link>
          </Button>
        }
      />
      <Streamed
        resolve={loaderData.staff}
        fallback={
          <SkeletonGroup label="Loading staff">
            <div aria-hidden>
              <StaffList
                staff={loaderData.roles.map((r) => ({ ...r, email: null }))}
                me={loaderData.me}
                waiting
              />
            </div>
          </SkeletonGroup>
        }
      >
        {(staff) => <StaffList staff={staff} me={loaderData.me} />}
      </Streamed>
      <Outlet />
    </>
  );
}
