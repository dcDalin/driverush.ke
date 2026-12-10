/**
 * `/school/:schoolId/passes/bank`: the owner sends the school's bank, in a
 * modal over the passes page: the bank picked from Paystack's list, then
 * the whole account shown back to check before it is sent (nothing can
 * check a Kenyan account number). DriveRush checks it too before it goes
 * live; a bank already being paid keeps being paid until then.
 */
import * as React from "react";

import { CloseTo, ModalForm } from "~/components/console/route-modal";
import { BankCheck, BankFields } from "~/components/school/bank-fields";
import { requireUser } from "~/lib/auth/require.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { RequestBankSchema } from "~/schemas/billing";

import type { Route } from "./+types/pass-bank";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function PassBank() {
  const d = useSchool();
  const closeTo = schoolPath(d.school.id, "passes");
  const here = schoolPath(d.school.id, "passes/bank");
  const form = useServerForm({
    schema: RequestBankSchema,
    key: "request-bank",
    action: here,
    defaultValues: {
      intent: "request-bank" as const,
      bankCode: "",
      accountNumber: "",
      accountName: "",
    },
  });
  const [bankName, setBankName] = React.useState("");
  // Owner only, with payments on, and not while one is being checked.
  const waiting = Boolean(d.passInfo?.pending_bank_label);
  if (!d.canManage || (waiting && !form.busy)) {
    return <CloseTo to={closeTo} />;
  }
  const replacing = Boolean(d.passInfo?.ready);
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Passes"
      size="md"
      title={replacing ? "Change your bank" : "Add your bank"}
      description="Paystack pays your share of every pass here. DriveRush calls you to check it against your bank letter before it goes live. We keep only the bank and the last four digits."
      submit={replacing ? "Send the new bank" : "Send to DriveRush"}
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
      <BankFields disabled={form.busy} onBank={setBankName} />
    </ModalForm>
  );
}
