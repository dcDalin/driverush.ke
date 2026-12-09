/**
 * The pass checkout, end to end (owner, 2026-11-25):
 *
 *   1. `beginCheckout` (the /pass action, as the learner): the database writes
 *      a pending payment with the amounts fixed; we start the payment on
 *      Paystack with our reference, the school's subaccount and DriveRush's
 *      cut (the database's, in shillings); the learner goes to Paystack's page (M-PESA prompt or card).
 *   2. Confirming is Supabase's (owner, 2026-12-09): the Edge Function
 *      `payments` asks Paystack how it ended and settles or fails the
 *      payment, from Paystack's webhook (`/webhook`), the return page
 *      (`/confirm`) and the reconcile job. Settling twice changes nothing,
 *      so whichever comes first wins.
 *
 * Nothing here trusts the browser or the webhook body for an amount: Paystack's
 * verify answer and the payment row are the only sources.
 */
import { startPassCheckout } from "~/database/billing/checkout";
import {
  failPayment,
  getSchoolSubaccount,
  recordCheckoutUrl,
} from "~/database/billing/settle.server";
import { fail, ok, type Result } from "~/database/result";
import { getSupabaseServiceClient } from "~/database/supabase/service.server";
import type { TypedSupabaseClient } from "~/database/types";
import type { BuyPassSchemaTypes } from "~/schemas/billing";

import { getPaystackEnv } from "./env.server";
import { initializeTransaction, PaystackError } from "./paystack.server";

export const PASS_DONE_PATH = "/pass/done";

type Fetch = typeof fetch;

/** Where Paystack sends the learner back: our return page, with the level to go on to. */
export function callbackUrl(requestUrl: string, level?: string) {
  const url = new URL(PASS_DONE_PATH, requestUrl);
  if (level) url.searchParams.set("level", level);
  return url.toString();
}

async function shareOf(reference: string) {
  const { data, error } = await getSupabaseServiceClient()
    .from("payments")
    .select("driverush_share_kes, school_id")
    .eq("provider", "paystack")
    .eq("provider_ref", reference)
    .single();
  if (error) throw error;
  return data;
}

/** Starts a payment and returns Paystack's checkout address. */
export async function beginCheckout(
  supabase: TypedSupabaseClient,
  input: BuyPassSchemaTypes,
  requestUrl: string,
  fetchFn?: Fetch,
): Promise<Result<{ url: string; reference: string }>> {
  const { secretKey } = getPaystackEnv();

  const started = await startPassCheckout(supabase, {
    plan: input.plan,
    ...(input.plan === "school_pass"
      ? {
          linkId: input.linkId,
          schoolCode: input.schoolCode,
          branchId: input.branchId,
        }
      : {}),
  });
  if (started.error !== null) return fail(started.error);
  const checkout = started.data;
  // A try of the last 30 minutes still waiting: back to its page.
  if (checkout.checkout_url) {
    return ok({ url: checkout.checkout_url, reference: checkout.reference });
  }

  let split: { subaccount: string; driverushShareKes: number } | undefined;
  if (checkout.school_id) {
    const subaccount = await getSchoolSubaccount(checkout.school_id);
    if (!subaccount) {
      await failPayment(checkout.reference, { why: "no subaccount" });
      return fail(
        "That school code does not take payments. Check it with your school.",
      );
    }
    const { driverush_share_kes } = await shareOf(checkout.reference);
    split = { subaccount, driverushShareKes: driverush_share_kes };
  }

  try {
    const started = await initializeTransaction(
      secretKey,
      {
        email: checkout.email,
        amountKes: checkout.amount_kes,
        reference: checkout.reference,
        callbackUrl: callbackUrl(requestUrl, input.level),
        metadata: {
          payment_id: checkout.payment_id,
          plan: input.plan,
          school: checkout.school_name,
        },
        split,
      },
      fetchFn,
    );
    await recordCheckoutUrl(checkout.reference, started.authorization_url);
    return ok({
      url: started.authorization_url,
      reference: checkout.reference,
    });
  } catch (error) {
    await failPayment(checkout.reference, {
      why: "initialize failed",
      message: error instanceof Error ? error.message : String(error),
    });
    if (error instanceof PaystackError) {
      return fail("Paystack could not start the payment. Try again.");
    }
    throw error;
  }
}
