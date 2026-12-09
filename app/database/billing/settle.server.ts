/**
 * The checkout's writes, with the service role (`~/lib/payments/pass-flow.server.ts`):
 * a try that could not start is failed, and its Paystack page kept. Settling
 * and refunding are the Edge Function `payments`'s (owner, 2026-12-09).
 */
import { toResult } from "../result";
import { getSupabaseServiceClient } from "../supabase/service.server";
import type { Json } from "../types";

export async function failPayment(reference: string, raw: Json) {
  return toResult(
    await getSupabaseServiceClient().rpc("fail_payment", {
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
