/**
 * `/console/finance/periods/:month/:verb`: close or reopen one accounting
 * month (DriveRush su), with the reason the books keep.
 */
import { Navigate, useParams } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { ModalForm, useCloseTo } from "~/components/console/route-modal";
import { TextareaField } from "~/components/ui/forms/server";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { monthSaid } from "~/lib/ledger/dates";
import { PeriodSchema } from "~/schemas/ledger";

import type { Route } from "./+types/finance-period";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function FinancePeriod() {
  const { month = "", verb = "" } = useParams();
  const closeTo = useCloseTo("/console/finance/periods");
  const here = `/console/finance/periods/${month}/${verb}`;
  const close = verb === "close";
  const form = useServerForm({
    schema: PeriodSchema,
    key: `period:${month}:${verb}`,
    action: here,
    defaultValues: {
      intent: close ? "close-period" : "reopen-period",
      month: `${month}-01`,
      reason: close ? `Month end ${month}` : "",
    },
  });
  if (!/^\d{4}-\d{2}$/.test(month) || (verb !== "close" && verb !== "reopen")) {
    return <Navigate to={closeTo} replace />;
  }
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Months"
      title={`${close ? "Close" : "Reopen"} ${monthSaid(month)}?`}
      description={
        close
          ? "No entry can be dated in this month once it is closed. Corrections go in the open month."
          : "Entries can be dated in this month again until it is closed once more."
      }
      submit={close ? "Close the month" : "Reopen the month"}
    >
      <HoneypotInputs />
      <TextareaField
        name="reason"
        label="Why"
        textareaProps={{ rows: 3, autoFocus: true }}
      />
    </ModalForm>
  );
}
