/**
 * `/console/schools/:schoolId/payments/allow-bank`: an early bank change, a
 * modal over the school's Payments tab (owner, 2026-12-19). A live bank
 * stays 30 days and a school sends at most 3 banks in 30 days; staff may
 * let it send a different one for 7 days, with a reason. The owner is told
 * (`bank_change_allowed`) and the school's activity keeps it.
 */
import { TextareaField } from "@workspace/ui/components/ui/forms/server";

import { ModalForm } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";
import { useServerForm } from "~/lib/forms/use-server-form";
import { BANK_RULES, bankHold } from "~/lib/payments/bank-rules";
import { AllowBankChangeSchema } from "~/schemas/billing";

import type { Route } from "./+types/school-allow-bank";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SchoolAllowBank() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school, bankRules } = useConsoleSchool();
  const id = school.school.id;
  const here = consoleSchoolPath(id, "payments/allow-bank");
  const form = useServerForm({
    schema: AllowBankChangeSchema,
    key: `allow-bank-change:${id}`,
    action: here,
    defaultValues: {
      intent: "allow-bank-change" as const,
      schoolId: id,
      note: "",
    },
  });
  const hold = bankHold(bankRules, "staff");
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={consoleSchoolPath(id, "payments")}
      label={school.school.name}
      title="Allow an early bank change"
      description={`${hold ? `${hold.title}. ` : ""}The owner may send a different bank for the next ${BANK_RULES.allowDays} days. They are told, with your reason, and it is recorded in the school's activity. DriveRush still checks the bank before it goes live.`}
      submit="Allow it"
    >
      <TextareaField
        name="note"
        label="Why"
        description="The owner reads it."
        disabled={form.busy}
        textareaProps={{
          rows: 3,
          maxLength: 300,
          autoFocus: true,
          placeholder: "Their bank closed the account.",
        }}
      />
    </ModalForm>
  );
}
