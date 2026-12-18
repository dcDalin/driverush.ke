/**
 * `/console/pricing/price/:code`: "Change price", a modal over Pricing (su
 * only; the database checks again). The list price of one of DriveRush's
 * own passes. A live offer keeps its own price; the next checkout without
 * one charges this.
 */
import { InputField } from "@workspace/ui/components/ui/forms/server";
import { Money } from "@workspace/ui/components/ui/money";
import { useParams, useRouteLoaderData } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { ModalForm } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { OwnPassCodeSchema, SetPlanPriceSchema } from "~/schemas/billing";

import type { Route } from "./+types/pricing-price";
import type { loader as pricingLoader } from "./pricing";

const CLOSE_TO = "/console/pricing";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function PricingPrice() {
  const params = useParams();
  const code = OwnPassCodeSchema.catch("learner_pass").parse(params.code);
  const page = useRouteLoaderData<typeof pricingLoader>(
    "routes/console/pricing",
  );
  const plan =
    page && "plans" in page ? page.plans.find((p) => p.code === code) : null;
  const here = `/console/pricing/price/${code}`;
  const form = useServerForm({
    schema: SetPlanPriceSchema,
    key: `set-plan-price:${code}`,
    action: here,
    defaultValues: {
      intent: "set-plan-price" as const,
      code,
      priceKes: plan?.price_kes ?? 1200,
    },
  });
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={CLOSE_TO}
      label="Pricing"
      title={`Change the price of ${plan?.name ?? "the pass"}`}
      description={
        plan ? (
          <>
            Now <Money>{kes(plan.price_kes)}</Money>. This is the list price: a
            live offer keeps its own price and shows this one struck out.
          </>
        ) : (
          "The list price of this pass."
        )
      }
      submit="Save the price"
    >
      <InputField
        name="priceKes"
        label="List price (KES)"
        disabled={form.busy}
        inputProps={{
          type: "number",
          inputMode: "numeric",
          min: 1,
          max: 100000,
          step: 10,
          autoFocus: true,
        }}
      />
    </ModalForm>
  );
}
