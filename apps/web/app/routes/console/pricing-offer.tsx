/**
 * `/console/pricing/offer`: "New offer", a modal over Pricing (su only; the
 * database checks again). A price on one of DriveRush's own passes for a
 * while, such as the launch's KES 10 month: below the list price, from a
 * Kenyan day (today when empty) to a last day (until stopped when empty),
 * never overlapping another offer on that pass.
 */
import {
  InputField,
  SelectField,
} from "@workspace/ui/components/ui/forms/server";
import { useRouteLoaderData } from "react-router";

import { kenyaToday } from "~/components/console/console-panels";
import { ModalForm } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { CreatePriceOfferSchema } from "~/schemas/billing";

import type { Route } from "./+types/pricing-offer";
import type { loader as pricingLoader } from "./pricing";

const HERE = "/console/pricing/offer";
const CLOSE_TO = "/console/pricing";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function PricingOffer() {
  const page = useRouteLoaderData<typeof pricingLoader>(
    "routes/console/pricing",
  );
  const plans = page && "plans" in page ? page.plans : [];
  const form = useServerForm({
    schema: CreatePriceOfferSchema,
    key: "create-price-offer",
    action: HERE,
    defaultValues: {
      intent: "create-price-offer" as const,
      code: "learner_pass" as const,
      priceKes: 10,
      label: "Launch month",
      startsOn: kenyaToday(),
      lastDay: "",
    },
  });
  return (
    <ModalForm
      form={form}
      here={HERE}
      closeTo={CLOSE_TO}
      label="Pricing"
      title="New offer"
      description="Learners see the offer's price large, the list price struck out, the offer's name and the days it has left. Never on a school's pass."
      submit="Save the offer"
    >
      <SelectField
        name="code"
        label="Pass"
        disabled={form.busy}
        options={plans.map((p) => ({
          label: `${p.name} (list KES ${p.price_kes.toLocaleString("en-KE")})`,
          value: p.code,
        }))}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="priceKes"
          label="Offer price (KES)"
          description="Below the list price."
          disabled={form.busy}
          inputProps={{ type: "number", inputMode: "numeric", min: 1 }}
        />
        <InputField
          name="label"
          label="Name learners see"
          disabled={form.busy}
          inputProps={{ maxLength: 40, placeholder: "Launch month" }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="startsOn"
          label="From"
          description="Empty: now."
          disabled={form.busy}
          inputProps={{ type: "date", min: kenyaToday() }}
        />
        <InputField
          name="lastDay"
          label="Last day"
          description="Ends at midnight that night. Empty: until you stop it."
          disabled={form.busy}
          inputProps={{ type: "date", min: kenyaToday() }}
        />
      </div>
    </ModalForm>
  );
}
