/**
 * The nightly re-check of payments still pending (half an hour to a week
 * old): Paystack is asked about each again (`confirmPayment`, the same as the
 * webhook and the return page), so a learner who paid is never left without
 * their pass because a webhook went missing. Settling is idempotent, so a
 * payment the webhook settles meanwhile changes nothing.
 */
import { listStalePendingPayments } from "~/database/billing/settle.server";
import { paymentsEnabled } from "~/lib/payments/env.server";
import { confirmPayment } from "~/lib/payments/pass-flow.server";

export async function reconcilePendingPayments() {
  if (!paymentsEnabled()) return { checked: 0, skipped: "payments off" };
  const references = await listStalePendingPayments();
  const tally = { checked: 0, paid: 0, failed: 0, waiting: 0, problems: 0 };
  for (const reference of references) {
    tally.checked += 1;
    try {
      const result = await confirmPayment(reference);
      if (result.outcome === "paid") tally.paid += 1;
      else if (result.outcome === "failed") tally.failed += 1;
      else if (result.outcome === "waiting") tally.waiting += 1;
      else {
        tally.problems += 1;
        console.error("[reconcile] settle refused", reference, result.message);
      }
    } catch (error) {
      tally.problems += 1;
      console.error("[reconcile] could not check", reference, error);
    }
  }
  return tally;
}
