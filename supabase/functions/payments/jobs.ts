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
 *   payouts    the payouts alone, every two hours (owner, 2026-12-15):
 *              Paystack sends no webhook when it pays a bank, so a payout
 *              shows on the dashboards within two hours of Paystack's.
 *   check      the payouts, then the check against Paystack (the daily
 *              run ends with it too; the console's "Check now" asks for it
 *              alone): Paystack's payments of the last week and its balance,
 *              handed with the payout import's problems to
 *              record_paystack_check, which compares them with DriveRush's
 *              copy and tells staff of anything that does not match.
 *   paystack   the schools the database marked (a change Paystack shows),
 *              each one's subaccounts put in step (paystack-sync.ts).
 *
 * reconcile ends with the subaccounts' sweep: Paystack's whole list against
 * the database (a deal that starts today, an edit made on Paystack's
 * dashboard, a mark a woken run missed).
 *
 * Plain functions of their dependencies, so `deno test` runs them with a
 * fake Paystack and fake database calls.
 */
import type {
  CheckResult,
  DailyResult,
  PaystackSyncResult,
  PayoutsResult,
  ReconcileResult,
} from "../_shared/contracts/payments.ts";
import type { Json } from "../_shared/database.types.ts";
import {
  type ConfirmDeps,
  confirmPayment,
} from "../_shared/payments/confirm.ts";
import {
  fetchBalance,
  fetchSubaccount,
  listKenyanBanks,
  listSettlements,
  listTransactions,
  type PaystackConfig,
  type PaystackPayment,
  type PaystackSettlement,
  settlementReferences,
  verifyTransaction,
} from "../_shared/paystack/client.ts";
import { toJson } from "./json.ts";
import { sweep, type SyncDeps, syncMarked } from "./paystack-sync.ts";

/** How many payments one run checks (the rest wait for the next quarter hour). */
export const RECONCILE_BATCH = 25;
/**
 * How far back payouts are asked for: as far as the check looks for a
 * sale's payout, so a sale is never called unpaid because its payout fell
 * out of the import (owner, 2026-12-15; it was 7 days).
 */
export const PAYOUT_DAYS = 30;
/** The check compares the payments of the last week... */
export const CHECK_DAYS = 7;
/**
 * ...up to three hours ago: a payment's own checks (the webhook, the
 * return page, the reconcile job at half an hour and two and a half) have
 * settled it by then.
 */
export const CHECK_GRACE_MS = 3 * 3_600_000;
/** Paystack is asked an hour wider on each side, so an edge is on both. */
export const CHECK_MARGIN_MS = 3_600_000;

/** What the check hands to record_paystack_check. */
export type PaystackCheck = {
  from: string;
  to: string;
  /** Paystack's payments, or null when it did not answer. */
  transactions: PaystackPayment[] | null;
  /** Paystack's balance in KES, or null when it did not answer. */
  balanceKes: number | null;
  /** The payout import's problems this run. */
  problems: string[];
};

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
  /** `record_paystack_check`: null when recorded, else why not. */
  recordCheck: (check: PaystackCheck) => Promise<string | null>;
  /** `replace_paystack_banks`: how many banks the forms now list. */
  replaceBanks: (banks: Json) => Promise<number>;
  /** The schools' subaccounts on Paystack (paystack-sync.ts). */
  sync: Omit<SyncDeps, "log" | "now">;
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
    subaccounts: { checked: 0, fixed: 0, failed: 0, found: 0 },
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
  try {
    tally.subaccounts = await sweep(syncDeps(deps));
  } catch (error) {
    tally.problems += 1;
    deps.log(`[paystack-sync] sweep: ${messageOf(error)}`);
  }
  return tally;
}

const syncDeps = (deps: JobDeps): SyncDeps => ({
  ...deps.sync,
  now: deps.now,
  log: deps.log,
});

/** Task `paystack`: the schools the database marked, put in step now. */
export async function syncPaystack(deps: JobDeps): Promise<PaystackSyncResult> {
  const tally = await syncMarked(syncDeps(deps));
  return { task: "paystack", ...tally };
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

/**
 * Paystack's payouts of the last week, DriveRush's own first, then each
 * school's. A school's are asked for by its subaccount's number (Paystack
 * filters payouts by it, not by the `ACCT_` code), and a payout that is
 * also in DriveRush's own list is never put on a school: that would mean
 * Paystack ignored the filter.
 */
export async function importPayouts(
  deps: JobDeps,
  task?: "daily",
): Promise<DailyResult>;
export async function importPayouts(
  deps: JobDeps,
  task: "payouts",
): Promise<PayoutsResult>;
export async function importPayouts(
  deps: JobDeps,
  task: "daily" | "payouts" = "daily",
): Promise<DailyResult | PayoutsResult> {
  const from = nairobiDaysAgo(deps.now(), PAYOUT_DAYS);
  const result = {
    imported: 0,
    known: 0,
    problems: 0,
    banks: 0,
  };
  const ours = new Set<string>();
  const accounts = ["", ...(await deps.payoutAccounts())];
  for (const subaccount of accounts) {
    let payouts: PaystackSettlement[];
    try {
      const filter = subaccount
        ? await subaccountNumber(deps, subaccount)
        : "none";
      payouts = await listSettlements(deps.paystack, {
        subaccount: filter,
        from,
      });
    } catch (error) {
      result.problems += 1;
      deps.log(`[payouts] ${subaccount || "none"}: ${messageOf(error)}`);
      // Without DriveRush's own list a school's cannot be checked against
      // it: the schools wait for the next run.
      if (!subaccount) break;
      continue;
    }
    if (!subaccount) for (const p of payouts) ours.add(p.id);
    else {
      const strays = payouts.filter((p) => ours.has(p.id));
      if (strays.length) {
        result.problems += 1;
        deps.log(
          `[payouts] ${subaccount}: Paystack answered DriveRush's own payouts; none recorded for the school`,
        );
        continue;
      }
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
        subaccount,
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
  if (task === "payouts") return { task, ...result };
  try {
    const banks = await listKenyanBanks(deps.paystack);
    result.banks = await deps.replaceBanks(
      banks.map((b) => ({ code: b.code, name: b.name })),
    );
  } catch (error) {
    result.problems += 1;
    deps.log(`[banks] ${messageOf(error)}`);
  }
  return { task, ...result };
}

/**
 * The daily run: the payouts, Paystack's banks, then the check against
 * Paystack with whatever the import could not do.
 */
export async function dailyRun(deps: JobDeps): Promise<DailyResult> {
  const problems: string[] = [];
  const result = await importPayouts(watching(deps, problems), "daily");
  return { ...result, checked: await checkPaystack(deps, problems) };
}

/** "Check now": the payouts, then the check (no banks). */
export async function checkRun(deps: JobDeps): Promise<CheckResult> {
  const problems: string[] = [];
  const result = await importPayouts(watching(deps, problems), "payouts");
  return {
    ...result,
    task: "check",
    checked: await checkPaystack(deps, problems),
  };
}

/** The same deps, with every payout problem the import logs also kept. */
function watching(deps: JobDeps, problems: string[]): JobDeps {
  return {
    ...deps,
    log: (line) => {
      if (line.startsWith("[payouts]")) problems.push(line);
      deps.log(line);
    },
  };
}

/**
 * Reads Paystack's payments around the window and its balance, and hands
 * them to the database to compare. Paystack not answering is not the end:
 * the check is recorded without what it could not read (and says so), so
 * the sales and payouts are still checked.
 */
export async function checkPaystack(
  deps: JobDeps,
  problems: string[],
): Promise<boolean> {
  const now = deps.now();
  const from = now - CHECK_DAYS * 864e5;
  const to = now - CHECK_GRACE_MS;
  let transactions: PaystackPayment[] | null = null;
  try {
    transactions = await listTransactions(deps.paystack, {
      from: new Date(from - CHECK_MARGIN_MS).toISOString(),
      to: new Date(now).toISOString(),
    });
  } catch (error) {
    deps.log(`[check] payments: ${messageOf(error)}`);
  }
  let balanceKes: number | null = null;
  try {
    balanceKes = await fetchBalance(deps.paystack);
  } catch (error) {
    deps.log(`[check] balance: ${messageOf(error)}`);
  }
  const refused = await deps.recordCheck({
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    transactions,
    balanceKes,
    problems,
  });
  if (refused !== null) {
    deps.log(`[check] not recorded: ${refused}`);
    return false;
  }
  return true;
}

/** A subaccount's number at Paystack, which its payouts are filed under. */
async function subaccountNumber(deps: JobDeps, code: string): Promise<string> {
  const state = await fetchSubaccount(deps.paystack, code);
  const id =
    state.id === null || state.id === undefined ? "" : String(state.id);
  if (!/^\d+$/.test(id)) throw new Error(`no number for ${code}`);
  return id;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
