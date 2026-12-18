/**
 * `/console/schools/:schoolId/payments/live`: live classes on, or a new live
 * percentage, a modal over the school's Payments tab (owner, 2026-12-18;
 * docs/live/economics.md). Staff pick a percentage in the su's range; it is
 * a new deal from today with the deal's own percentage, so the owner is
 * emailed the agreement and live classes start once they accept it. It
 * shows what the percentage is at the school's price, and the ceiling.
 * While something blocks it (no live bank, set-up, the ceiling) it says why
 * and sends nothing.
 */
import {
  InputField,
  TextareaField,
} from "@workspace/ui/components/ui/forms/server";
import { Money } from "@workspace/ui/components/ui/money";

import { ModalForm } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";
import { useServerForm } from "~/lib/forms/use-server-form";
import { liveSwitchBlock } from "~/lib/live/status-words";
import { cutOf, kesSaid } from "~/lib/payments/deal";
import {
  AdminLiveOnSchema,
  LIVE_PERCENT_HARD_MAX,
  LIVE_PERCENT_HARD_MIN,
  TOTAL_PERCENT_HARD_MAX,
} from "~/schemas/live";

import type { Route } from "./+types/school-live";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SchoolLive() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school, live } = useConsoleSchool();
  const id = school.school.id;
  const here = consoleSchoolPath(id, "payments/live");
  const on = live?.live_percent != null;
  const min = live?.live_percent_min ?? LIVE_PERCENT_HARD_MIN;
  const max = live?.live_percent_max ?? LIVE_PERCENT_HARD_MAX;
  const ceiling = live?.total_percent_max ?? TOTAL_PERCENT_HARD_MAX;
  const deal = live?.deal_percent ?? 0;
  const form = useServerForm({
    schema: AdminLiveOnSchema,
    key: `set-school-live:${id}`,
    action: here,
    defaultValues: {
      intent: "set-school-live" as const,
      schoolId: id,
      livePercent: live?.live_percent ?? live?.default_live_percent ?? 10,
      note: "",
    },
  });
  const percent = Number(form.methods.watch("livePercent"));
  const inRange = Number.isInteger(percent) && percent >= min && percent <= max;
  const over = inRange && deal + percent > ceiling;
  const price = live?.price_kes ?? null;
  // Off and blocked by more than the percentage: say why, send nothing.
  const block =
    live && !on && live.blocked && live.blocked !== "live_over_ceiling"
      ? liveSwitchBlock(live)
      : null;
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={consoleSchoolPath(id, "payments")}
      label={school.school.name}
      title={on ? "Change the live percentage" : "Switch on live classes"}
      description={
        block ??
        `A new deal from today: the deal's ${deal}% stays and DriveRush keeps the live percentage more of each pass. The owner is emailed the agreement; live classes start once they accept it.`
      }
      submit={on ? "Save the new percentage" : "Switch on"}
    >
      <InputField
        name="livePercent"
        label="Live classes (% of each pass, on top of the deal)"
        description={
          !inRange ? (
            `${min}% to ${max}%.`
          ) : over ? (
            `The deal's ${deal}% and ${percent}% come to ${deal + percent}%, over the ${ceiling}% ceiling.`
          ) : price ? (
            <>
              DriveRush keeps {deal + percent}% in all. At the school's{" "}
              <Money>{kesSaid(price)}</Money>,{" "}
              <Money>{kesSaid(cutOf(price, percent))}</Money> of each pass is
              for live classes, and the school keeps{" "}
              <Money>
                {kesSaid(price - cutOf(price, deal) - cutOf(price, percent))}
              </Money>
              , less Paystack's fee.
            </>
          ) : (
            `DriveRush keeps ${deal + percent}% in all (at most ${ceiling}%).`
          )
        }
        disabled={form.busy || Boolean(block)}
        inputProps={{
          type: "number",
          inputMode: "numeric",
          min,
          max,
          step: 1,
          autoFocus: true,
        }}
      />
      <TextareaField
        name="note"
        label="Note for the school (optional)"
        description="On the agreement and in the email."
        disabled={form.busy || Boolean(block)}
        textareaProps={{ rows: 2, placeholder: "Live classes from January." }}
      />
    </ModalForm>
  );
}
