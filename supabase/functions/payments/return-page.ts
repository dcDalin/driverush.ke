/**
 * The return page's question (`/pass/done`, owner 2026-12-09: the site asks
 * Supabase, never Paystack): how does my payment stand? Asked with the
 * learner's own session, so the payment is read through RLS and only its
 * payer gets an answer; Paystack is asked only when our side has not heard
 * yet, with the same `confirmPayment` as the webhook.
 */
import type { ConfirmResult } from "../_shared/contracts/payments.ts";
import type { Confirmed } from "../_shared/payments/confirm.ts";

export type MyPayment =
  | { status: string }
  /** No such payment of theirs. */
  | null
  /** The session was refused. */
  | "unauthorised";

export type ReturnPageDeps = {
  /** The payment's status, read as the learner (RLS: their own only). */
  myPayment: (token: string, reference: string) => Promise<MyPayment>;
  confirm: (reference: string) => Promise<Confirmed>;
};

export async function confirmMine(
  token: string,
  reference: string,
  deps: ReturnPageDeps,
): Promise<ConfirmResult | "unauthorised" | "not_found"> {
  const payment = await deps.myPayment(token, reference);
  if (payment === "unauthorised") return "unauthorised";
  if (payment === null) return "not_found";
  if (payment.status === "succeeded") return { outcome: "paid" };
  if (payment.status === "refunded") return { outcome: "refunded" };
  return { outcome: (await deps.confirm(reference)).outcome };
}
