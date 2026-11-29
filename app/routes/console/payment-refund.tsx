/**
 * `/console/payments/:paymentId/refund`: refund one of DriveRush's own
 * passes in full (DriveRush su), a modal over the payments list. Paystack
 * sends the money back over a few days; the pass ends and the books post
 * the refund when Paystack's webhook confirms it. A pass bought through a
 * school is never refunded by DriveRush (owner, 2026-11-28).
 */
import { useLocation, useParams } from "react-router";

import { ConfirmModal, useCloseTo } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";

import type { Route } from "./+types/payment-refund";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function PaymentRefund() {
  const { paymentId = "" } = useParams();
  const { search } = useLocation();
  const closeTo = useCloseTo(`/console/payments${search}`);
  return (
    <ConfirmModal
      here={`/console/payments/${paymentId}/refund`}
      closeTo={closeTo}
      label="Payments"
      title="Refund this pass in full?"
      body="Paystack returns the whole payment to the learner. Its fee is not returned. The pass ends when Paystack confirms the refund, and the books post it then."
      confirm="Refund"
      fields={{ intent: "refund-payment", paymentId }}
    />
  );
}
