/**
 * The return page's question to Supabase (owner, 2026-12-09: the site asks
 * Supabase, never Paystack): how does my payment stand? The Edge Function
 * `payments` (`/confirm`) answers with the learner's own session, so only
 * the payer is answered, and asks Paystack only when our side has not
 * heard yet. A write (it may settle the payment), so a `Result`.
 */
import {
  type ConfirmRequest,
  ConfirmResult,
} from "~shared/contracts/payments.ts";

import { fail, ok, type Result } from "../result";
import type { TypedSupabaseClient } from "../types";

export async function confirmMyPayment(
  supabase: TypedSupabaseClient,
  reference: string,
): Promise<Result<ConfirmResult>> {
  const body: ConfirmRequest = { reference };
  const { data, error } = await supabase.functions.invoke<unknown>(
    "payments/confirm",
    { body },
  );
  if (error) return fail("We could not check your payment just now.");
  const answer = ConfirmResult.safeParse(data);
  return answer.success
    ? ok(answer.data)
    : fail("We could not check your payment just now.");
}
