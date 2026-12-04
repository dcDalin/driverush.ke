/**
 * `/console/schools/:schoolId/payments/deal`: "Change deal", a modal over
 * the school's Payments tab (owner, 2026-12-03). A new deal: what DriveRush
 * keeps of each pass (KES 50 to 800), from today or a later day (never
 * backdated), for a number of months, with a note the school reads. The
 * owner is emailed the agreement (a school in set-up gets it at the
 * hand-over). It warns when the new share puts the school's own price
 * below its minimum: learners could not pay until the owner sets a new one.
 */
import { kenyaToday } from "~/components/console/console-panels";
import { ModalForm } from "~/components/console/route-modal";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "~/components/ui/alert";
import { InputField, TextareaField } from "~/components/ui/forms/server";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";
import { useServerForm } from "~/lib/forms/use-server-form";
import {
  currentDeal,
  kesSaid,
  minSchoolShareOf,
  priceTooLow,
} from "~/lib/payments/deal";
import {
  DEAL_SHARE_MAX,
  DEAL_SHARE_MIN,
  SetDealSchema,
} from "~/schemas/billing";

import type { Route } from "./+types/school-deal";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function SchoolDeal() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school, inside } = useConsoleSchool();
  const id = school.school.id;
  const here = consoleSchoolPath(id, "payments/deal");
  const deal = currentDeal(inside.deals);
  const payments = school.payments;
  const minSchoolShare = minSchoolShareOf(payments);
  const form = useServerForm({
    schema: SetDealSchema,
    key: `set-deal:${id}`,
    action: here,
    defaultValues: {
      intent: "set-deal" as const,
      schoolId: id,
      shareKes:
        deal?.driverush_share_kes ?? payments?.driverush_share_kes ?? 300,
      months: 6,
      startsOn: kenyaToday(),
      note: "",
    },
  });
  const share = Number(form.methods.watch("shareKes"));
  const low = priceTooLow(payments?.price_kes, share, minSchoolShare);
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={consoleSchoolPath(id, "payments")}
      label={school.school.name}
      title="Change the deal"
      description="A new deal: what DriveRush keeps of each pass a learner buys through this school. The owner is emailed the agreement and reads it on their dashboard."
      submit="Save the new deal"
    >
      <InputField
        name="shareKes"
        label="DriveRush keeps (KES a pass)"
        description={
          Number.isFinite(share) &&
          share >= DEAL_SHARE_MIN &&
          share <= DEAL_SHARE_MAX
            ? `The school's lowest price becomes ${kesSaid(share + minSchoolShare)}.`
            : `KES ${DEAL_SHARE_MIN} to ${DEAL_SHARE_MAX}.`
        }
        disabled={form.busy}
        inputProps={{
          type: "number",
          inputMode: "numeric",
          min: DEAL_SHARE_MIN,
          max: DEAL_SHARE_MAX,
          step: 10,
          autoFocus: true,
        }}
      />
      {low && payments ? (
        <Alert>
          <AlertBody>
            <AlertTitle>The school's price would be too low</AlertTitle>
            <AlertDescription>
              It charges {kesSaid(payments.price_kes)}, below{" "}
              {kesSaid(share + minSchoolShare)}. Once this deal starts, learners
              cannot pay through it until the owner sets a new price. Tell them
              first.
            </AlertDescription>
          </AlertBody>
        </Alert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="startsOn"
          label="From"
          description="Today or later, never earlier."
          disabled={form.busy}
          inputProps={{ type: "date", min: kenyaToday() }}
        />
        <InputField
          name="months"
          label="For (months)"
          disabled={form.busy}
          inputProps={{
            type: "number",
            inputMode: "numeric",
            min: 1,
            max: 24,
          }}
        />
      </div>
      <TextareaField
        name="note"
        label="Note for the school (optional)"
        description="On the agreement and in the email."
        disabled={form.busy}
        textareaProps={{ rows: 2, placeholder: "Launch partner rate." }}
      />
    </ModalForm>
  );
}
