/**
 * `/console/schools/:schoolId/payments/bank`: staff set the school's bank
 * themselves, in a modal over the payments page. Only for a bank already
 * checked with the school: it goes live at once, with no review, so the
 * whole account is shown back before it is sent.
 */
import { InputField } from "@workspace/ui/components/ui/forms/server";
import * as React from "react";

import { ModalForm } from "~/components/console/route-modal";
import { BankCheck, BankFields } from "~/components/school/bank-fields";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";
import { useServerForm } from "~/lib/forms/use-server-form";
import { SetUpPaymentsSchema } from "~/schemas/billing";

import type { Route } from "./+types/school-bank";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SchoolBank() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school } = useConsoleSchool();
  const { id, name, slug } = school.school;
  const here = consoleSchoolPath(id, "payments/bank");
  const live = Boolean(school.payments?.ready);
  const form = useServerForm({
    schema: SetUpPaymentsSchema,
    key: `set-up-payments:${id}`,
    action: here,
    defaultValues: {
      intent: "set-up-payments" as const,
      schoolId: id,
      code:
        school.payments?.code ??
        slug
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 12),
      bankCode: "",
      accountNumber: "",
      accountName: name,
    },
  });
  const [bankName, setBankName] = React.useState("");
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={consoleSchoolPath(id, "payments")}
      label={name}
      size="md"
      title={live ? "Change the bank yourself" : "Set the bank yourself"}
      description="Only for a bank you have already checked with the school. It goes live at once, with no review."
      submit={live ? "Change bank" : "Turn on payments"}
      check={{
        render: () => {
          const v = form.methods.getValues();
          return (
            <BankCheck
              bankName={bankName}
              accountNumber={v.accountNumber}
              accountName={v.accountName}
            />
          );
        },
      }}
    >
      <InputField
        name="code"
        label="Pass code"
        disabled={form.busy}
        inputProps={{ autoCapitalize: "characters" }}
      />
      <BankFields disabled={form.busy} onBank={setBankName} />
    </ModalForm>
  );
}
