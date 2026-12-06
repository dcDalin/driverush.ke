/**
 * `/console/pricing/terms`: the school pass's terms, a modal over Pricing
 * (su only; the database checks again): the self-enrolment fee and the part
 * of it left with the school for Paystack's fee, a new school's first deal
 * and its months, and the least a school keeps above its deal. A school
 * priced under a new floor stops selling until its owner sets a new price.
 */
import { useRouteLoaderData } from "react-router";

import { ModalForm } from "~/components/console/route-modal";
import { InputField } from "~/components/ui/forms/server";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { SetSchoolPassTermsSchema } from "~/schemas/billing";

import type { Route } from "./+types/pricing-terms";
import type { loader as pricingLoader } from "./pricing";

const HERE = "/console/pricing/terms";
const CLOSE_TO = "/console/pricing";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

const NUMBER = { type: "number", inputMode: "numeric" } as const;

export default function PricingTerms() {
  const page = useRouteLoaderData<typeof pricingLoader>(
    "routes/console/pricing",
  );
  const terms = page && "terms" in page ? page.terms : null;
  const form = useServerForm({
    schema: SetSchoolPassTermsSchema,
    key: "set-school-pass-terms",
    action: HERE,
    defaultValues: {
      intent: "set-school-pass-terms" as const,
      selfEnrolFeeKes: terms?.selfEnrolFeeKes ?? 200,
      selfEnrolCoverKes: terms?.selfEnrolCoverKes ?? 6,
      defaultShareKes: terms?.defaultShareKes ?? 300,
      minSchoolShareKes: terms?.minSchoolShareKes ?? 50,
      dealMonths: terms?.dealMonths ?? 6,
    },
  });
  return (
    <ModalForm
      form={form}
      here={HERE}
      closeTo={CLOSE_TO}
      label="Pricing"
      title="School pass terms"
      description="A school's own price stays its owner's. A higher margin or deal can put a school under its floor: it stops selling until the owner sets a new price."
      submit="Save the terms"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="selfEnrolFeeKes"
          label="Self-enrolment fee (KES)"
          description="Each month of a learner the school did not bring."
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 0, max: 5000, autoFocus: true }}
        />
        <InputField
          name="selfEnrolCoverKes"
          label="Of it, left with the school (KES)"
          description="Covers Paystack's fee on the fee."
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 0 }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="defaultShareKes"
          label="A new school's deal (KES a pass)"
          description="KES 50 to 800."
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 50, max: 800, step: 10 }}
        />
        <InputField
          name="dealMonths"
          label="A deal's months"
          disabled={form.busy}
          inputProps={{ ...NUMBER, min: 1, max: 24 }}
        />
      </div>
      <InputField
        name="minSchoolShareKes"
        label="School's margin above its deal (KES)"
        description="Its price floor is the deal plus this. At least KES 20."
        disabled={form.busy}
        inputProps={{ ...NUMBER, min: 20, max: 1000 }}
      />
    </ModalForm>
  );
}
