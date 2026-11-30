/**
 * POST /api/webhooks/paystack: Paystack tells us a payment ended.
 *
 * No session: the gate is Paystack's signature over the raw body. Then we
 * never trust the body for the outcome: `confirmPayment` asks Paystack again
 * and settles or fails the payment (idempotent, so a retry or the learner's
 * return page arriving first changes nothing). A refund done in the Paystack
 * dashboard stops the pass, once Paystack confirms it (`refundProcessed`).
 *
 * Answers 200 once the event is handled or not ours, 401 on a bad signature,
 * and 500 when our side failed, so Paystack tries again (every 3 minutes,
 * then hourly for 72 hours).
 */
import {
  isFinalSettleRefusal,
  refundPayment,
} from "~/database/billing/settle.server";
import { getPaystackEnv } from "~/lib/payments/env.server";
import { confirmPayment } from "~/lib/payments/pass-flow.server";
import { refundProcessed } from "~/lib/payments/paystack.server";
import {
  ourReference,
  readSignedPaystackEvent,
  refundReference,
} from "~/lib/payments/webhook.server";

import type { Route } from "./+types/webhooks.paystack";

const NOT_OURS = "We could not find that.";

export async function action({ request }: Route.ActionArgs) {
  const signed = await readSignedPaystackEvent(request);
  if (!signed.ok) return new Response(null, { status: signed.status });
  const { event, data } = signed.event;

  if (event === "charge.success") {
    const reference = ourReference(data.reference);
    if (!reference) return new Response(null, { status: 200 });
    const confirmed = await confirmPayment(reference);
    // Paystack could not be asked: let it send the event again.
    if (confirmed.outcome === "waiting" && confirmed.status === "unknown") {
      return new Response(null, { status: 500 });
    }
    if (confirmed.outcome === "problem" && confirmed.message !== NOT_OURS) {
      console.error("paystack webhook: settle refused", reference, confirmed);
      // Paid, but our side refused. A refusal that will not change (an
      // amount mismatch, say) stays in the logs for staff; anything else
      // (the database was busy) is tried again by Paystack.
      if (!isFinalSettleRefusal(confirmed.message)) {
        return new Response(null, { status: 500 });
      }
    }
    return new Response(null, { status: 200 });
  }

  if (event === "refund.processed") {
    const reference = refundReference(data);
    if (!reference) return new Response(null, { status: 200 });
    // The signed body is not enough to end a pass: Paystack is asked whether
    // it really refunded this payment (the pen test, 2026-11-28).
    let confirmed: boolean;
    try {
      confirmed = await refundProcessed(getPaystackEnv().secretKey, reference);
    } catch {
      return new Response(null, { status: 500 });
    }
    if (!confirmed) {
      console.error(
        "paystack webhook: refund not found at Paystack",
        reference,
      );
      return new Response(null, { status: 200 });
    }
    const refunded = await refundPayment(reference, data as never);
    if (refunded.error && refunded.error !== NOT_OURS) {
      return new Response(null, { status: 500 });
    }
    return new Response(null, { status: 200 });
  }

  return new Response(null, { status: 200 });
}
