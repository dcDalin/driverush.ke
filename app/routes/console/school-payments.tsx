/**
 * `/console/schools/:schoolId/payments`: whether the school takes
 * payments, its code, price and bank, a bank its owner sent, its deal with
 * DriveRush (and every deal before it), and what it earned. Each change is a
 * modal route over this page (`deal`: Change deal).
 */
import { Outlet } from "react-router";

import { SchoolPaymentsBlock } from "~/components/console/school-payments";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useConsoleSchool } from "~/lib/console/use-console-school";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/school-payments";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function SchoolPayments() {
  const { school, inside, earnings } = useConsoleSchool();
  const { students } = useSchool();
  return (
    <>
      <SchoolPaymentsBlock
        schoolId={school.school.id}
        payments={school.payments}
        deals={inside.deals}
        earnings={earnings}
        expectedPayments={students.filter((s) => s.status !== "pending").length}
      />
      <Outlet />
    </>
  );
}
