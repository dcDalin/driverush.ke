/**
 * The payment flow's writes, with the service role: only after Paystack
 * itself said how a payment ended (`~/lib/payments/pass-flow.server.ts`), from
 * the webhook or the return page. Settling and refunding are idempotent in the
 * database, so both may call them.
 */
import { reasonFor, toResult } from "../result";
import { getSupabaseServiceClient } from "../supabase/service.server";
import type { Json } from "../types";

export async function settlePayment(input: {
  reference: string;
  amountKes: number;
  feeKes: number;
  raw: Json;
}) {
  return toResult(
    await getSupabaseServiceClient().rpc("settle_payment", {
      p_reference: input.reference,
      p_amount_kes: input.amountKes,
      p_fee_kes: input.feeKes,
      p_raw: input.raw,
    }),
  );
}

/**
 * Settle refusals that will never change however often Paystack asks (the
 * payment is not ours, the amounts differ, it was refunded): the webhook
 * answers 200 for these and 500 for anything else, so Paystack tries again.
 */
const FINAL_SETTLE_REFUSALS = new Set(
  ["not_found", "amount_mismatch", "refunded", "no_payer", "no_branch"].map(
    (code) => reasonFor({ message: code }),
  ),
);

export function isFinalSettleRefusal(message: string): boolean {
  return FINAL_SETTLE_REFUSALS.has(message);
}

/**
 * Payments still pending a while after they started (a webhook that never
 * came, a learner who closed the tab): the nightly job asks Paystack about
 * each one again. Newest first, at most `limit`.
 */
export async function listStalePendingPayments(limit = 50): Promise<string[]> {
  const now = Date.now();
  const { data, error } = await getSupabaseServiceClient()
    .from("payments")
    .select("provider_ref")
    .eq("provider", "paystack")
    .eq("status", "pending")
    .lt("created_at", new Date(now - 30 * 60_000).toISOString())
    .gt("created_at", new Date(now - 7 * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? [])
    .map((row) => row.provider_ref)
    .filter((ref): ref is string => ref !== null);
}

export async function failPayment(reference: string, raw: Json) {
  return toResult(
    await getSupabaseServiceClient().rpc("fail_payment", {
      p_reference: reference,
      p_raw: raw,
    }),
  );
}

export async function refundPayment(reference: string, raw: Json) {
  return toResult(
    await getSupabaseServiceClient().rpc("refund_payment", {
      p_reference: reference,
      p_raw: raw,
    }),
  );
}

/** The Paystack subaccount a school's share settles to, or null if not set up. */
export async function getSchoolSubaccount(
  schoolId: string,
): Promise<string | null> {
  const { data, error } = await getSupabaseServiceClient()
    .from("school_payment_settings")
    .select("paystack_subaccount_code, is_active")
    .eq("school_id", schoolId)
    .maybeSingle();
  if (error) throw error;
  return data?.is_active ? (data.paystack_subaccount_code ?? null) : null;
}

/**
 * Keeps Paystack's checkout page on the try, so a second Buy goes back to it.
 * Only an https page is kept (`payments.checkout_url` refuses the rest): the
 * local fake Paystack's http page is simply not offered again.
 */
export async function recordCheckoutUrl(reference: string, url: string) {
  if (!url.startsWith("https://")) return;
  const { error } = await getSupabaseServiceClient()
    .from("payments")
    .update({ checkout_url: url })
    .eq("provider", "paystack")
    .eq("provider_ref", reference)
    .eq("status", "pending");
  if (error) console.error("[payments] checkout url not kept:", error.message);
}
