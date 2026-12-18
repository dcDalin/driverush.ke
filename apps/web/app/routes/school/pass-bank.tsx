/**
 * `/school/:schoolId/passes/bank`: the owner sends the school's bank, in a
 * modal over the passes page: the bank picked from Paystack's list, then
 * the whole account shown back to check before it is sent (nothing can
 * check a Kenyan account number). DriveRush checks it too before it goes
 * live; a bank already being paid keeps being paid until then. A bank sent
 * while another is waiting replaces it (owner, 2026-12-11). While the
 * database would refuse a new bank (owner, 2026-12-19: a live bank stays 30
 * days, 3 sends in 30 days) the form does not open: the passes page says
 * why and until when.
 */
import * as React from "react";

import { CloseTo, ModalForm } from "~/components/console/route-modal";
import { BankCheck, BankFields } from "~/components/school/bank-fields";
import { requireUser } from "~/lib/auth/require.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { bankHold, sendsLeftSaid } from "~/lib/payments/bank-rules";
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
  // Owner only. A bank waiting for DriveRush's check is replaced; none is
  // sent while the bank rules hold (a typed address included).
  if (!d.canManage || bankHold(d.bankRules)) return <CloseTo to={closeTo} />;
  const sendsLeft = sendsLeftSaid(d.bankRules);
  const waiting = d.passInfo?.pending_bank_label ?? null;
  const replacing = Boolean(d.passInfo?.ready) || Boolean(waiting);
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Passes"
      size="md"
      title={
        waiting
          ? "Send a different bank"
          : replacing
            ? "Change your bank"
            : "Add your bank"
      }
      description={`Paystack pays your share of every pass here. DriveRush calls you to check it against your bank letter before it goes live. We keep only the bank and the last four digits.${waiting ? ` It replaces ${waiting}, which DriveRush will not check.` : ""}${sendsLeft ? ` ${sendsLeft}.` : ""}`}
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
