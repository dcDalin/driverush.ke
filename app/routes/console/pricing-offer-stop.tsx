/**
 * `/console/pricing/offer/:offerId/stop`: stop a price offer now (su only;
 * the database checks again). A scheduled one never starts; a live one ends
 * and the list price is back for the next checkout.
 */
import { useParams } from "react-router";

import { ConfirmModal } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";

import type { Route } from "./+types/pricing-offer-stop";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function PricingOfferStop() {
  const { offerId = "" } = useParams();
  return (
    <ConfirmModal
      here={`/console/pricing/offer/${offerId}/stop`}
      closeTo="/console/pricing"
      label="Pricing"
      title="Stop this offer?"
      body="It ends now: the next checkout charges the list price. Payments already started keep the offer's price."
      confirm="Stop the offer"
      fields={{ intent: "stop-price-offer", offerId }}
    />
  );
}
