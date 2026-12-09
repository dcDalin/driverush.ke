/**
 * Paystack's webhook (owner, 2026-12-09: Paystack calls Supabase, not the
 * site). The gate is Paystack's signature over the raw body, checked before
 * anything is parsed. The body is never trusted for an outcome:
 *
 *   charge.success     Paystack is asked again (`confirmPayment`, as the
 *                      return page and the reconcile job do) and the payment
 *                      settled or failed; settling twice changes nothing.
 *   refund.processed   Paystack is asked whether it really refunded the
 *                      payment (the pen test, 2026-11-28), then the pass
 *                      stops (`refund_payment`).
 *
 * The answer is all Paystack reads: 200 once handled or not ours, 401 on a
 * bad signature, 400 on a body that is not an event, and 500 when our side
 * could not finish, so Paystack sends it again (every 3 minutes, then
 * hourly for 72 hours).
 */
import { z } from "zod";

import type { Json } from "../_shared/database.types.ts";
import type { Confirmed } from "../_shared/payments/confirm.ts";
import { verifySignature } from "../_shared/paystack/client.ts";
import { toJson } from "./json.ts";

/**
 * `settle_payment` refusals that will not change however often Paystack
 * asks (not ours, the amounts differ, refunded, no payer or branch): 200,
 * left in the logs for staff. Anything else (the database was busy) is 500.
 */
export const FINAL_SETTLE_REFUSALS: ReadonlySet<string> = new Set([
  "not_found",
  "amount_mismatch",
  "refunded",
  "no_payer",
  "no_branch",
]);

export type WebhookDeps = {
  secretKey: string;
  confirm: (reference: string) => Promise<Confirmed>;
  /** Paystack's own word that it refunded this payment; throws if it cannot be asked. */
  refundProcessed: (reference: string) => Promise<boolean>;
  /** `refund_payment`: null once the pass stopped (or had), else the refusal's code. */
  refund: (reference: string, raw: Json) => Promise<string | null>;
  log: (line: string) => void;
};

const PaystackEvent = z.object({
  event: z.string(),
  data: z.record(z.string(), z.unknown()),
});

/** Our references start dr_; anything else on the account is not ours. */
export function ourReference(value: unknown): string | null {
  return typeof value === "string" && /^dr_[A-Za-z0-9_]+$/.test(value)
    ? value
    : null;
}

/** The transaction a refund event is about. */
export function refundReference(data: Record<string, unknown>): string | null {
  const transaction = z
    .object({ reference: z.unknown() })
    .partial()
    .safeParse(data.transaction);
  return (
    ourReference(data.transaction_reference) ??
    ourReference(transaction.success ? transaction.data.reference : undefined)
  );
}

function parseEvent(raw: string) {
  try {
    return PaystackEvent.safeParse(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** The status to answer Paystack with. */
export async function paystackWebhook(
  raw: string,
  headers: Headers,
  deps: WebhookDeps,
): Promise<200 | 400 | 401 | 500> {
  const signed = await verifySignature(raw, headers, deps.secretKey);
  if (!signed.ok) return 401;
  const parsed = parseEvent(raw);
  if (!parsed?.success) return 400;
  const { event, data } = parsed.data;

  if (event === "charge.success") {
    const reference = ourReference(data.reference);
    if (!reference) return 200;
    const confirmed = await deps.confirm(reference);
    // Paystack could not be asked: let it send the event again.
    if (confirmed.outcome === "waiting" && confirmed.status === "unknown") {
      return 500;
    }
    if (confirmed.outcome === "problem") {
      if (confirmed.message === "not_found") return 200;
      deps.log(`[webhook] settle refused: ${reference} ${confirmed.message}`);
      return FINAL_SETTLE_REFUSALS.has(confirmed.message) ? 200 : 500;
    }
    return 200;
  }

  if (event === "refund.processed") {
    const reference = refundReference(data);
    if (!reference) return 200;
    let processed: boolean;
    try {
      processed = await deps.refundProcessed(reference);
    } catch {
      return 500;
    }
    if (!processed) {
      deps.log(`[webhook] refund not found at Paystack: ${reference}`);
      return 200;
    }
    const refused = await deps.refund(reference, toJson(data));
    if (refused !== null && refused !== "not_found") {
      deps.log(`[webhook] refund refused: ${reference} ${refused}`);
      return 500;
    }
    return 200;
  }

  return 200;
}
