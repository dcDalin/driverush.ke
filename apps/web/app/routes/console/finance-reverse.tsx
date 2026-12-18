/**
 * `/console/finance/journal/:entryId/reverse`: reverse one entry (DriveRush
 * su), a modal over the journal. The same lines on the other side, dated
 * today, with the reason; an entry is reversed once, and a reversal never.
 */
import { TextareaField } from "@workspace/ui/components/ui/forms/server";
import { useLocation, useParams } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { ModalForm, useCloseTo } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { ReverseEntrySchema } from "~/schemas/ledger";

import type { Route } from "./+types/finance-reverse";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function FinanceReverse() {
  const { entryId = "" } = useParams();
  const { search } = useLocation();
  const closeTo = useCloseTo(`/console/finance/journal${search}`);
  const here = `/console/finance/journal/${entryId}/reverse`;
  const form = useServerForm({
    schema: ReverseEntrySchema,
    key: `reverse-entry:${entryId}`,
    action: here,
    defaultValues: { intent: "reverse-entry", entryId, memo: "" },
  });
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Journal"
      title="Reverse this entry?"
      description="Its lines are posted again today on the other side, so the books show both the entry and its correction."
      submit="Reverse it"
    >
      <HoneypotInputs />
      <TextareaField
        name="memo"
        label="Why"
        textareaProps={{ rows: 3, autoFocus: true }}
      />
    </ModalForm>
  );
}
