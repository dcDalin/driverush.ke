/**
 * `/console/schools/:schoolId/payments/deal`: "Change deal", a modal over
 * the school's Payments tab (owner, 2026-12-03). A new deal: the percentage
 * of each pass's price DriveRush keeps (10% to 50%, owner 2026-12-06), from
 * today or a later day (never backdated), for a number of months, with a
 * note the school reads. The owner is emailed the agreement (a school in
 * set-up gets it at the hand-over). It shows what the percentage means at
 * the school's own price.
 */
import {
  InputField,
  TextareaField,
} from "@workspace/ui/components/ui/forms/server";
import { Money } from "@workspace/ui/components/ui/money";

import { kenyaToday } from "~/components/console/console-panels";
import { ModalForm } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";
import { useServerForm } from "~/lib/forms/use-server-form";
import { currentDeal, cutOf, kesSaid } from "~/lib/payments/deal";
import {
  DEAL_PERCENT_DEFAULT,
  DEAL_PERCENT_MAX,
  DEAL_PERCENT_MIN,
  SetDealSchema,
} from "~/schemas/billing";

import type { Route } from "./+types/school-deal";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SchoolDeal() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school, inside } = useConsoleSchool();
  const id = school.school.id;
  const here = consoleSchoolPath(id, "payments/deal");
  const deal = currentDeal(inside.deals);
  const payments = school.payments;
  const form = useServerForm({
    schema: SetDealSchema,
    key: `set-deal:${id}`,
    action: here,
    defaultValues: {
      intent: "set-deal" as const,
      schoolId: id,
      percent:
        deal?.driverush_percent ??
        payments?.driverush_percent ??
        DEAL_PERCENT_DEFAULT,
      months: 6,
      startsOn: kenyaToday(),
      note: "",
    },
  });
  const percent = Number(form.methods.watch("percent"));
  const inRange =
    Number.isInteger(percent) &&
    percent >= DEAL_PERCENT_MIN &&
    percent <= DEAL_PERCENT_MAX;
  const price = payments?.price_kes ?? null;
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={consoleSchoolPath(id, "payments")}
      label={school.school.name}
      title="Change the deal"
      description="A new deal: the percentage of each pass's price DriveRush keeps when a learner buys through this school. The owner is emailed the agreement and reads it on their dashboard."
      submit="Save the new deal"
    >
      <InputField
        name="percent"
        label="DriveRush keeps (% of each pass)"
        description={
          inRange && price ? (
            <>
              At the school's <Money>{kesSaid(price)}</Money>, DriveRush keeps{" "}
              <Money>{kesSaid(cutOf(price, percent))}</Money> and the school{" "}
              <Money>{kesSaid(price - cutOf(price, percent))}</Money>, less
              Paystack's fee.
            </>
          ) : (
            `${DEAL_PERCENT_MIN}% to ${DEAL_PERCENT_MAX}%.`
          )
        }
        disabled={form.busy}
        inputProps={{
          type: "number",
          inputMode: "numeric",
          min: DEAL_PERCENT_MIN,
          max: DEAL_PERCENT_MAX,
          step: 1,
          autoFocus: true,
        }}
      />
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
