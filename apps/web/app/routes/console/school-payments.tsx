/**
 * `/console/schools/:schoolId/payments`: first, today's "Paid to <school>'s
 * bank so far" and "Paystack owes <school> now" (owner, 2026-12-17; the
 * frame streams `money_now`), then whether the school takes
 * payments, its code, price and bank, a bank its owner sent, its deal with
 * DriveRush (and every deal before it), and what it earned. Each change is a
 * modal route over this page (`deal`: Change deal; `live`, `live-off`: live
 * classes on, changed or off; `allow-bank`: an early bank change).
 */
import { Outlet } from "react-router";

import { SchoolPaymentsBlock } from "~/components/console/school-payments";
import { StreamedMoneyNow } from "~/components/ledger/money-now";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useConsoleSchool } from "~/lib/console/use-console-school";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/school-payments";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SchoolPayments() {
  const { school, inside, earnings, moneyNow, live, bankRules } =
    useConsoleSchool();
  const { students } = useSchool();
  return (
    <>
      <StreamedMoneyNow
        who={{ kind: "school-for-staff", name: school.school.name }}
        resolve={moneyNow}
        under="plain"
      />
      <SchoolPaymentsBlock
        schoolId={school.school.id}
        payments={school.payments}
        deals={inside.deals}
        earnings={earnings}
        expectedPayments={students.filter((s) => s.status !== "pending").length}
        liveClasses={live}
        bankRules={bankRules}
      />
      <Outlet />
    </>
  );
}
