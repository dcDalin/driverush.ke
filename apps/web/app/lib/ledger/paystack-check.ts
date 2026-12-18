/**
 * The words for the check against Paystack (owner, 2026-12-15; hourly
 * since 2026-12-16):
 * each thing that does not match as one plain line for the console's
 * Finance overview, and what to do about it. The kinds are
 * `ledger/functions/paystack_check.sql`'s.
 */
import { money } from "@workspace/ui/lib/money";

import type { PaystackIssue } from "~/database/ledger/paystack-check";

export type IssueLine = { badge: string; text: string; todo: string };

const ref = (i: PaystackIssue) => i.reference ?? "(no reference)";
const kes = (n: number | undefined) => (n === undefined ? "?" : money(n));

/** One issue as a line for staff. Unknown kinds still say something. */
export function issueLine(i: PaystackIssue): IssueLine {
  switch (i.kind) {
    case "paystack_only":
      return {
        badge: "Payment",
        text: `Paystack took ${kes(i.amount_kes)} (${ref(i)}) that DriveRush has no record of.`,
        todo: "Find it on Paystack and tell DriveRush tech.",
      };
    case "not_ours":
      return {
        badge: "Payment",
        text: `Paystack took ${kes(i.amount_kes)} (${ref(i)}) that is not a DriveRush checkout.`,
        todo: "Check what took it on the Paystack business.",
      };
    case "paid_not_settled":
      return {
        badge: "Payment",
        text: `Paystack took ${kes(i.amount_kes)} (${ref(i)}) but DriveRush has it ${i.ours ?? "unpaid"}${i.school ? ` (${i.school})` : ""}.`,
        todo: "The learner may have paid with no pass: find the payment and settle it.",
      };
    case "settled_not_paid":
      return {
        badge: "Payment",
        text: `DriveRush has ${ref(i)} paid but Paystack has it ${i.theirs === "missing" ? "nowhere" : (i.theirs ?? "unpaid")}.`,
        todo: "Look it up on Paystack before anything else.",
      };
    case "refunded_at_paystack":
      return {
        badge: "Refund",
        text: `Paystack reversed ${ref(i)} but DriveRush still has it paid.`,
        todo: "Record the refund in DriveRush.",
      };
    case "amount_differs":
      return {
        badge: "Payment",
        text: `${ref(i)}: DriveRush has ${i.ours ?? "?"}, Paystack ${i.theirs ?? "?"}.`,
        todo: "Look it up on Paystack.",
      };
    case "fee_differs":
      return {
        badge: "Fee",
        text: `${ref(i)}: Paystack's fee is KES ${i.theirs ?? "?"}, DriveRush has KES ${i.ours ?? "?"}.`,
        todo: "Tell DriveRush tech: the dashboards show DriveRush's figure.",
      };
    case "not_paid_out":
      return {
        badge: "Payout",
        text: `${kes(i.amount_kes)} to ${i.payee ?? "DriveRush"} for ${ref(i)} (paid ${i.paid_on ?? "?"}) is in no payout yet.`,
        todo: "Check the payouts on Paystack; if it was paid, press Check now.",
      };
    case "payout_differs":
      return {
        badge: "Payout",
        text: `${i.payee ?? "DriveRush"} payout ${i.payout ?? "?"} on ${i.paid_on ?? "?"}: ${kes(i.amount_kes)} paid, ${kes(i.expected_kes)} expected.`,
        todo: "Compare its sales on Paystack.",
      };
    case "payout_without_sales":
      return {
        badge: "Payout",
        text: `${i.payee ?? "DriveRush"} payout ${i.payout ?? "?"} on ${i.paid_on ?? "?"} (${kes(i.amount_kes)}) lists no sales.`,
        todo: "Compare it on Paystack.",
      };
    case "job_problem":
      return {
        badge: "Job",
        text: i.detail ?? "The payout import met a problem.",
        todo: "Tell DriveRush tech.",
      };
    case "paystack_unreachable":
      return {
        badge: "Paystack",
        text: "Some of Paystack's payments could not be read, so they were not compared.",
        todo: "The next hour's check reads them again; tell DriveRush tech if it stays.",
      };
    case "and_more":
      return {
        badge: "More",
        text: `And ${i.count ?? "more"} more not listed.`,
        todo: "Tell DriveRush tech.",
      };
    default:
      return {
        badge: "Check",
        text: `${i.kind}${i.reference ? ` (${i.reference})` : ""}`,
        todo: "Tell DriveRush tech.",
      };
  }
}

/**
 * A check older than three hours means the hourly job has missed twice
 * (owner, 2026-12-16: it runs at ten past every hour).
 */
export const CHECK_LATE_HOURS = 3;
export function checkIsLate(checkedAt: string, now: number): boolean {
  return now - Date.parse(checkedAt) > CHECK_LATE_HOURS * 3_600_000;
}
