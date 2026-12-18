/**
 * `/console/schools/:schoolId/sponsorship`: when the school's cars take
 * turns on the board. A new period is a modal route over this page.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlusIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Link, Outlet } from "react-router";

import { Sponsorships } from "~/components/console/console-panels";
import { Section } from "~/components/console/shell";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";

import type { Route } from "./+types/school-sponsorship";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SchoolSponsorship() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school } = useConsoleSchool();
  const id = school.school.id;
  return (
    <>
      <Section
        title="Sponsorship"
        description="A sponsoring school is named among the board's driving schools on the site."
        actions={
          <Button asChild variant="rush" size="sm">
            <Link
              to={consoleSchoolPath(id, "sponsorship/new")}
              preventScrollReset
            >
              <Icon icon={PlusIcon} size={16} />
              New period
            </Link>
          </Button>
        }
      >
        <Sponsorships schoolId={id} sponsorships={school.sponsorships} />
      </Section>
      <Outlet />
    </>
  );
}
