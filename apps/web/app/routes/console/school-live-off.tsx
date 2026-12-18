/**
 * `/console/schools/:schoolId/payments/live-off`: live classes off, a yes or
 * no over the school's Payments tab (owner, 2026-12-18). A new deal from
 * today without the live percentage; it keeps the acceptance the deal had
 * (it only lowers DriveRush's share), the owner is emailed the agreement
 * and Paystack's split follows.
 */
import { ConfirmModal } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";

import type { Route } from "./+types/school-live-off";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SchoolLiveOff() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school, live } = useConsoleSchool();
  const id = school.school.id;
  const deal = live?.deal_percent;
  return (
    <ConfirmModal
      here={consoleSchoolPath(id, "payments/live-off")}
      closeTo={consoleSchoolPath(id, "payments")}
      label={school.school.name}
      title="Switch off live classes?"
      body={`A new deal from today${deal != null ? ` at the deal's ${deal}%` : ""}, without live classes. The owner is emailed the agreement. ${live?.pending_acceptance ? "The deal in force is not accepted yet, so the owner still accepts this one." : "It keeps the owner's yes: it only lowers DriveRush's share."} Paystack's split follows.`}
      confirm="Switch off"
      fields={{ intent: "school-live-off", schoolId: id }}
    />
  );
}
