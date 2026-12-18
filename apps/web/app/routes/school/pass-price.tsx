/**
 * `/school/:schoolId/passes/price`: what the school's learners pay, set by
 * its owner in a modal over the passes page. At least the lowest price every
 * school shares (KES 100); no ceiling. DriveRush keeps the school's deal, a
 * percentage of the price (owner, 2026-12-06), with its live classes' part
 * when the school has them (owner, 2026-12-18), shown as the owner types.
 */

import { InputField } from "@workspace/ui/components/ui/forms/server";
import { Money } from "@workspace/ui/components/ui/money";

import { kes } from "~/components/account/pass-offers";
import { CloseTo, ModalForm } from "~/components/console/route-modal";
import { requireUser } from "~/lib/auth/require.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { cutOf } from "~/lib/payments/deal";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { SetPassPriceSchema } from "~/schemas/billing";

import type { Route } from "./+types/pass-price";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function PassPrice() {
  const d = useSchool();
  const closeTo = schoolPath(d.school.id, "passes");
  const here = schoolPath(d.school.id, "passes/price");
  const info = d.passInfo;
  const form = useServerForm({
    schema: SetPassPriceSchema,
    key: "set-pass-price",
    action: here,
    defaultValues: {
      intent: "set-pass-price" as const,
      priceKes: info?.price_kes ?? 0,
    },
  });
  if (!info || !d.canManage) return <CloseTo to={closeTo} />;
  // The deal's percentage and, with live classes, theirs (owner,
  // 2026-12-18): each part rounded down, as the checkout fixes them.
  const livePercent = info.live_percent ?? 0;
  const percent = info.driverush_percent + livePercent;
  const min = info.min_price_kes;
  const typed = Number(form.methods.watch("priceKes"));
  const cut =
    Number.isInteger(typed) && typed >= min
      ? cutOf(typed, info.driverush_percent) + cutOf(typed, livePercent)
      : null;
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={closeTo}
      label="Passes"
      title="Change your price"
      description="What a learner pays for a month of the full course through your school. New payments use it at once."
      submit="Save price"
    >
      <InputField
        name="priceKes"
        label="Price for your learners (KES)"
        description={
          cut !== null ? (
            <>
              You earn <Money>{kes(typed - cut)}</Money> per learner, less
              Paystack's fee; DriveRush keeps <Money>{kes(cut)}</Money> (
              {percent}%). At least <Money>{kes(min)}</Money>.
            </>
          ) : (
            <>
              At least <Money>{kes(min)}</Money>. DriveRush keeps {percent}% of
              it.
            </>
          )
        }
        disabled={form.busy}
        inputProps={{
          type: "number",
          inputMode: "numeric",
          min,
          step: 1,
          autoFocus: true,
        }}
      />
    </ModalForm>
  );
}
