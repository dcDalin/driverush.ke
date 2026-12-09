/**
 * Paystack's last word on a payment, written to the database (owner,
 * 2026-11-25): asked from the webhook, the return page and the reconcile
 * job alike. Nothing here trusts a browser or a webhook body for an amount:
 * Paystack's verify answer and the payment row are the only sources, and
 * settling twice changes nothing, so whichever comes first wins.
 *
 * Shared by the site and the Edge Function `payments`; each side brings its
 * own Paystack config and database calls (`ConfirmDeps`).
 */
import { PaystackError, type VerifiedTransaction } from "../paystack/client.ts";

export type Confirmed =
  | { outcome: "paid" }
  | { outcome: "failed"; status: string }
  | { outcome: "waiting"; status: string }
  | { outcome: "problem"; message: string };

export type ConfirmDeps = {
  verify: (reference: string) => Promise<VerifiedTransaction>;
  /** `settle_payment`: null when it settled (or had already), else why not. */
  settle: (input: {
    reference: string;
    amountKes: number;
    feeKes: number;
    raw: VerifiedTransaction["raw"];
  }) => Promise<string | null>;
  /** `fail_payment`: a failed payment can still settle later if Paystack says so. */
  fail: (reference: string, raw: VerifiedTransaction["raw"]) => Promise<void>;
};

/** Paystack's words for a payment that will not be paid as it stands. */
const ENDED = new Set(["failed", "abandoned", "reversed"]);

export async function confirmPayment(
  reference: string,
  deps: ConfirmDeps,
): Promise<Confirmed> {
  let verified: VerifiedTransaction;
  try {
    verified = await deps.verify(reference);
  } catch (error) {
    if (error instanceof PaystackError) {
      return { outcome: "waiting", status: "unknown" };
    }
    throw error;
  }

  if (verified.succeeded) {
    const refused = await deps.settle({
      reference,
      amountKes: verified.amountKes,
      feeKes: verified.feeKes,
      raw: verified.raw,
    });
    return refused === null
      ? { outcome: "paid" }
      : { outcome: "problem", message: refused };
  }

  if (ENDED.has(verified.status)) {
    await deps.fail(reference, verified.raw);
    return { outcome: "failed", status: verified.status };
  }
  return { outcome: "waiting", status: verified.status };
}
