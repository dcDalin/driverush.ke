/**
 * The payment jobs pg_cron asks for (owner, 2026-12-09; the SQL side is
 * supabase/schemas/billing/functions/payment_jobs.sql):
 *
 *   reconcile  the pending payments due a check (claimed by the database,
 *              which moves each one's next check along the back-off): ask
 *              Paystack how each ended and settle or fail it, the same as
 *              the webhook and the return page do. A learner who paid is
 *              never left without their pass because a webhook went missing.
 *   daily      Paystack's payouts of the last week, DriveRush's own and each
 *              school's subaccount: each recorded once and posted from "at
 *              Paystack" to the bank when paid (ledger_record_settlement),
 *              checked against the sales it pays out. A payout already
 *              recorded as paid is not asked about again. Then
 *              Paystack's Kenyan banks, for the bank forms (one call a day
 *              keeps public.paystack_banks current; no page asks Paystack).
 *              Last, each school's split on Paystack is brought in step
 *              with its deal (a deal that started today; split.ts).
 *
 * Plain functions of their dependencies, so `deno test` runs them with a
 * fake Paystack and fake database calls.
 */
import type {
  DailyResult,
  ReconcileResult,
} from "../_shared/contracts/payments.ts";
import type { Json } from "../_shared/database.types.ts";
import {
  type ConfirmDeps,
  confirmPayment,
} from "../_shared/payments/confirm.ts";
import {
  listKenyanBanks,
  listSettlements,
  type PaystackConfig,
  type PaystackSettlement,
  settlementReferences,
  verifyTransaction,
} from "../_shared/paystack/client.ts";
import { toJson } from "./json.ts";
import { type SplitDeps, syncSplits } from "./split.ts";

/** How many payments one run checks (the rest wait for the next quarter hour). */
export const RECONCILE_BATCH = 25;
/** How far back payouts are asked for. */
export const PAYOUT_DAYS = 7;

export type SettlementRecord = {
  paystackId: string;
  /** A school's subaccount, or "" for DriveRush's own payouts. */
  subaccount: string;
  amountKes: number;
  feesKes: number;
  settledOn: string;
  status: string;
  paymentRefs: string[];
  raw: Json;
};

export type JobDeps = {
  paystack: PaystackConfig;
  /** `claim_payment_checks`: references due a check, claimed for this run. */
  claimChecks: (limit: number) => Promise<string[]>;
  settle: ConfirmDeps["settle"];
  fail: ConfirmDeps["fail"];
  /** `payout_accounts`: the schools' subaccounts. */
  payoutAccounts: () => Promise<string[]>;
  /** `recorded_settlements`: of these payout ids, those recorded as paid. */
  recordedSettlements: (ids: string[]) => Promise<string[]>;
  /** `ledger_record_settlement`: null when recorded, else why not. */
  recordSettlement: (record: SettlementRecord) => Promise<string | null>;
  /** `replace_paystack_banks`: how many banks the forms now list. */
  replaceBanks: (banks: Json) => Promise<number>;
  /** The schools' splits on Paystack (a deal that started today). */
  splits: Omit<SplitDeps, "log">;
  now: () => number;
  log: (line: string) => void;
};

export async function reconcile(deps: JobDeps): Promise<ReconcileResult> {
  const references = await deps.claimChecks(RECONCILE_BATCH);
  const tally: ReconcileResult = {
    task: "reconcile",
    checked: 0,
    paid: 0,
    failed: 0,
    waiting: 0,
    problems: 0,
  };
  for (const reference of references) {
    tally.checked += 1;
    try {
      const result = await confirmPayment(reference, {
        verify: (ref) => verifyTransaction(deps.paystack, ref),
        settle: deps.settle,
        fail: deps.fail,
      });
      if (result.outcome === "problem") {
        tally.problems += 1;
        deps.log(
          `[reconcile] ${reference}: settle refused (${result.message})`,
        );
      } else {
        tally[result.outcome] += 1;
      }
    } catch (error) {
      tally.problems += 1;
      deps.log(`[reconcile] ${reference}: ${messageOf(error)}`);
    }
  }
  return tally;
}

/** Nairobi's date `days` before now, YYYY-MM-DD. */
export function nairobiDaysAgo(now: number, days: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now - days * 864e5));
}

export async function importPayouts(deps: JobDeps): Promise<DailyResult> {
  const from = nairobiDaysAgo(deps.now(), PAYOUT_DAYS);
  const accounts = ["none", ...(await deps.payoutAccounts())];
  const result: DailyResult = {
    task: "daily",
    imported: 0,
    known: 0,
    problems: 0,
    banks: 0,
    splits: 0,
  };
  for (const subaccount of accounts) {
    let payouts: PaystackSettlement[];
    try {
      payouts = await listSettlements(deps.paystack, { subaccount, from });
    } catch (error) {
      result.problems += 1;
      deps.log(`[payouts] ${subaccount}: ${messageOf(error)}`);
      continue;
    }
    const known = new Set(
      payouts.length
        ? await deps.recordedSettlements(payouts.map((p) => p.id))
        : [],
    );
    for (const payout of payouts) {
      if (known.has(payout.id)) {
        result.known += 1;
        continue;
      }
      let paymentRefs: string[] = [];
      if (payout.status === "success") {
        try {
          paymentRefs = await settlementReferences(deps.paystack, payout.id);
        } catch (error) {
          // Recorded without them: the check against its sales waits.
          deps.log(`[payouts] ${payout.id} references: ${messageOf(error)}`);
        }
      }
      const refused = await deps.recordSettlement({
        paystackId: payout.id,
        subaccount: subaccount === "none" ? "" : subaccount,
        amountKes: payout.amountKes,
        feesKes: payout.feesKes,
        settledOn: payout.settledOn,
        status: payout.status,
        paymentRefs,
        raw: toJson(payout.raw),
      });
      if (refused === null) result.imported += 1;
      else {
        result.problems += 1;
        deps.log(`[payouts] ${payout.id}: ${refused}`);
      }
    }
  }
  try {
    const banks = await listKenyanBanks(deps.paystack);
    result.banks = await deps.replaceBanks(
      banks.map((b) => ({ code: b.code, name: b.name })),
    );
  } catch (error) {
    result.problems += 1;
    deps.log(`[banks] ${messageOf(error)}`);
  }
  // A deal that starts today (or a split Paystack refused before): every
  // school's split brought in step with its deal.
  try {
    const splits = await syncSplits({ ...deps.splits, log: deps.log }, null);
    result.splits = splits.set;
    result.problems += splits.failed;
  } catch (error) {
    result.problems += 1;
    deps.log(`[split] ${messageOf(error)}`);
  }
  return result;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
