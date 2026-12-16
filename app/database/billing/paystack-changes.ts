/**
 * The changes that need Paystack, asked of Supabase (owner, 2026-12-09:
 * the Paystack key lives only in Supabase; the site presents). Each goes to
 * the Edge Function `payments` with the caller's own session, so the
 * database's checks and RLS decide as they would for the caller; the
 * function answers done or a refusal, said here in the site's words.
 * Writes, so each answers a `Result`.
 */
import type { z } from "zod";

import { type Bank, matchBanks } from "~/lib/payments/bank-search";
import {
  type BankRequest,
  type BankReview,
  type BankSet,
  type BankStatusRequest,
  BankStatusResult,
  type ChangeRefusal,
  ChangeResult,
  type CheckoutRequest,
  CheckoutResult,
  type RefundRequest,
  type SplitSyncRequest,
} from "~shared/contracts/payments.ts";

import { fail, ok, reasonFor, type Result } from "../result";
import type { TypedSupabaseClient } from "../types";

const NO_ANSWER = "Something went wrong. Try again.";

/** A refusal in the site's words; `paystack` is what to say when Paystack said no. */
function said(
  refusal: ChangeRefusal,
  paystack: (detail?: string) => string,
): string {
  switch (refusal.message) {
    case "paystack":
      return paystack(refusal.detail);
    case "no_subaccount":
      return "That school code does not take payments. Check it with your school.";
    case "not_refundable":
      return "Only a settled payment can be refunded.";
    case "origin":
      return NO_ANSWER;
    default:
      return reasonFor(refusal);
  }
}

const paystackSaid = (detail?: string) =>
  detail ? `Paystack said: ${detail}` : "Paystack did not answer. Try again.";

async function ask<S extends z.ZodType>(
  supabase: TypedSupabaseClient,
  route: string,
  body: unknown,
  answer: S,
): Promise<z.infer<S> | null> {
  const { data, error } = await supabase.functions.invoke<unknown>(
    `payments/${route}`,
    { body: body as Record<string, unknown> },
  );
  if (error) return null;
  const parsed = answer.safeParse(data);
  return parsed.success ? parsed.data : null;
}

async function change(
  supabase: TypedSupabaseClient,
  route: string,
  body: BankRequest | BankSet | BankReview | RefundRequest | SplitSyncRequest,
): Promise<Result<null>> {
  const answer = await ask(supabase, route, body, ChangeResult);
  if (!answer) return fail(NO_ANSWER);
  return answer.ok ? ok(null) : fail(said(answer.refusal, paystackSaid));
}

/**
 * The learner's checkout: a pending payment with the amounts fixed by the
 * database, then Paystack's page to send them to (it sends them back to
 * `/pass/done` on `origin`, the configured site).
 */
export async function startCheckout(
  supabase: TypedSupabaseClient,
  input: Omit<CheckoutRequest, "origin">,
  origin: string,
): Promise<Result<{ url: string; reference: string }>> {
  const body: CheckoutRequest = { ...input, origin: new URL(origin).origin };
  const answer = await ask(supabase, "checkout", body, CheckoutResult);
  if (!answer) return fail("Paystack could not start the payment. Try again.");
  if (!answer.ok) {
    return fail(
      said(
        answer.refusal,
        () => "Paystack could not start the payment. Try again.",
      ),
    );
  }
  return ok({ url: answer.url, reference: answer.reference });
}

/** The school's owner sends their bank for DriveRush's check. */
export const sendSchoolBank = (
  supabase: TypedSupabaseClient,
  input: BankRequest,
) => change(supabase, "bank-request", input);

/** DriveRush su set a school's bank and code, live at once. */
export const setSchoolBank = (supabase: TypedSupabaseClient, input: BankSet) =>
  change(supabase, "bank-set", input);

/** DriveRush staff approve or turn down the bank an owner sent. */
export const decideSchoolBank = (
  supabase: TypedSupabaseClient,
  input: BankReview,
) => change(supabase, "bank-review", input);

/**
 * DriveRush staff, after a deal change (or to try again): the school's
 * split on its Paystack subaccount brought to its deal (owner, 2026-12-11).
 * A school with no live bank has nothing to change.
 */
export const syncSchoolSplit = (
  supabase: TypedSupabaseClient,
  schoolId: string,
) => change(supabase, "split-sync", { schoolId });

/** What Paystack holds for a school's bank (staff), from `/bank-status`. */
export type SchoolBankStatus = Omit<
  Extract<BankStatusResult, { ok: true }>,
  "ok"
>;

const NO_PAYSTACK = "Couldn't reach Paystack.";

/**
 * Staff: Paystack's side of a school's live or waiting bank (its bank, the
 * last four digits, the account's name if Paystack has one, and whether
 * someone verified it on Paystack's dashboard). A read, answered as a
 * `Result` because Paystack may not answer.
 */
export async function getSchoolBankStatus(
  supabase: TypedSupabaseClient,
  input: BankStatusRequest,
): Promise<Result<SchoolBankStatus>> {
  const answer = await ask(supabase, "bank-status", input, BankStatusResult);
  if (!answer) return fail(NO_PAYSTACK);
  if (!answer.ok) return fail(said(answer.refusal, () => NO_PAYSTACK));
  const { ok: _ok, ...status } = answer;
  return ok(status);
}

/**
 * su refunds a settled payment of DriveRush's own pass at Paystack; the
 * pass ends and the books post it once Paystack confirms.
 */
export const refundPayment = (
  supabase: TypedSupabaseClient,
  paymentId: string,
) => change(supabase, "refund", { paymentId });

/**
 * Paystack's Kenyan banks whose name holds `q` (all of them when empty),
 * for the bank picker's search (`/api/paystack-banks`). The list is
 * Paystack's own, refreshed daily in Supabase, about fifty banks, so all of
 * it is read and matched here (`matchBanks`: "I&M" finds "I & M Bank Kenya
 * Ltd"). A Kenyan bank has no branches at Paystack, its code alone names it.
 */
export async function searchPaystackBanks(
  supabase: TypedSupabaseClient,
  q: string,
): Promise<Bank[]> {
  const { data, error } = await supabase
    .from("paystack_banks")
    .select("code, name")
    .order("name")
    .limit(500);
  if (error) throw error;
  return matchBanks(data, q);
}
