/**
 * The payment jobs pg_cron asks for (owner, 2026-12-09; the SQL side is
 * supabase/schemas/billing/functions/payment_jobs.sql):
 *
 *   reconcile  the pending payments due a check (claimed by the database,
 *              which moves each one's next check along the back-off): ask
 *              Paystack how each ended and settle or fail it, the same as
 *              the webhook and the return page do. A learner who paid is
 *              never left without their pass because a webhook went missing.
 *   daily      Paystack's Kenyan banks, for the bank forms (one call a
 *              day keeps public.paystack_banks current; no page asks
 *              Paystack).
 *   queue      the jobs of the hourly check against Paystack (owner,
 *              2026-12-16; ledger/functions/paystack_runs.sql), a few at a
 *              time: DriveRush's payouts and Paystack's balance, one
 *              school's payouts, or six hours of Paystack's payments. A
 *              payout is recorded once and posted from "at Paystack" to the
 *              bank when paid (ledger_record_settlement); the payments are
 *              handed back to be compared. A call stops well inside the
 *              free plan's limits and wakes the next while jobs are left.
 *   check      a check started now and worked through in the same call
 *              (the end-to-end tests; the console's "Check now" starts one
 *              through the database instead).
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
  QueueResult,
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
  PaystackError,
  type PaystackPayment,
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
/** Paystack is asked an hour wider on each side, so an edge is on both. */
export const CHECK_MARGIN_MS = 3_600_000;
/**
 * One call's share of a check (owner, 2026-12-16): jobs claimed ten at a
 * time, four at once, and no more than forty or a minute a call, well
 * inside the free plan's 2 s of CPU and 150 s a call. A thousand schools'
 * jobs take some twenty-five calls, each waking the next.
 */
export const QUEUE_BATCH = 10;
export const QUEUE_PARALLEL = 4;
export const QUEUE_JOBS = 40;
export const QUEUE_MS = 60_000;

/** One job of a check, as claim_paystack_jobs hands it out. */
export type PaystackJob = {
  msgId: number;
  runId: string;
  unit: "payouts" | "payments";
  /** A school's payouts; null for DriveRush's own (and for payments). */
  schoolId: string | null;
  /** The school's current subaccount, and Paystack's number for it if known. */
  subaccount: string | null;
  subaccountNumber: string | null;
  /** A payments job's slice: created in [from, to). */
  from: string | null;
  to: string | null;
};

/** How a job went, for finish_paystack_job. */
export type JobOutcome =
  | { retry: true }
  | {
      problems: string[];
      /** A payments job: Paystack's payments (null: not read). */
      transactions?: PaystackPayment[] | null;
      /** DriveRush's payouts job: Paystack's balance (null: not read). */
      balance_kes?: number | null;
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
  /** `start_paystack_run`: a check started now (null: cannot run here). */
  startRun: () => Promise<string | null>;
  /** `claim_paystack_jobs`: up to `batch` of a check's jobs. */
  claimJobs: (batch: number) => Promise<PaystackJob[]>;
  /** `finish_paystack_job`. */
  finishJob: (job: PaystackJob, outcome: JobOutcome) => Promise<void>;
  /** `continue_paystack_queue`: wakes the next call while jobs wait. */
  continueQueue: () => Promise<boolean>;
  /** `remember_subaccount_number`. */
  rememberNumber: (code: string, number: string) => Promise<void>;
  /** `settlements_elsewhere`: of these payout ids, those another payee's. */
  settlementsElsewhere: (
    ids: string[],
    schoolId: string | null,
  ) => Promise<string[]>;
  /**
   * `recorded_settlements`: of these payout ids, those recorded as paid
   * with their sales (one recorded without them is read again).
   */
  recordedSettlements: (ids: string[]) => Promise<string[]>;
  /** `ledger_record_settlement`: null when recorded, else why not. */
  recordSettlement: (record: SettlementRecord) => Promise<string | null>;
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

/** Task `daily`: Paystack's Kenyan banks, for the bank forms. */
export async function dailyRun(deps: JobDeps): Promise<DailyResult> {
  try {
    const banks = await listKenyanBanks(deps.paystack);
    const count = await deps.replaceBanks(
      banks.map((b) => ({ code: b.code, name: b.name })),
    );
    return { task: "daily", banks: count, problems: 0 };
  } catch (error) {
    deps.log(`[banks] ${messageOf(error)}`);
    return { task: "daily", banks: 0, problems: 1 };
  }
}

type Tally = Omit<QueueResult, "task">;

/**
 * Task `queue`: a check's jobs, a batch at a time, a few at once, until
 * none wait or this call's share is done; then, with jobs left, the next
 * call is woken. A job whose answer could not be given back stays hidden
 * until its timeout and is done again then.
 */
export async function queueRun(deps: JobDeps): Promise<QueueResult> {
  return { task: "queue", ...(await workQueue(deps)) };
}

/** Task `check`: a check started now, its jobs worked through here. */
export async function checkRun(deps: JobDeps): Promise<CheckResult> {
  const run = await deps.startRun();
  return { task: "check", started: run !== null, ...(await workQueue(deps)) };
}

async function workQueue(deps: JobDeps): Promise<Tally> {
  const started = deps.now();
  const tally: Tally = {
    jobs: 0,
    imported: 0,
    known: 0,
    retried: 0,
    problems: 0,
    more: false,
  };
  while (tally.jobs < QUEUE_JOBS) {
    if (deps.now() - started >= QUEUE_MS) break;
    const batch = await deps.claimJobs(
      Math.min(QUEUE_BATCH, QUEUE_JOBS - tally.jobs),
    );
    if (batch.length === 0) return tally;
    await inParallel(batch, QUEUE_PARALLEL, async (job) => {
      const outcome = await runJob(deps, job, tally);
      if ("retry" in outcome) tally.retried += 1;
      else tally.problems += outcome.problems.length;
      try {
        await deps.finishJob(job, outcome);
      } catch (error) {
        deps.log(`[queue] job ${job.msgId}: ${messageOf(error)}`);
      }
    });
    tally.jobs += batch.length;
  }
  tally.more = true;
  try {
    await deps.continueQueue();
  } catch (error) {
    deps.log(`[queue] next call: ${messageOf(error)}`);
  }
  return tally;
}

/** Runs `work` on every item, at most `limit` at once. */
async function inParallel<T>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      if (item !== undefined) await work(item);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
}

/**
 * Whether Paystack's failure is worth asking again in a few minutes: it
 * asked us to slow down, or it (or the way to it) failed on its side.
 */
function passing(error: unknown): boolean {
  if (error instanceof PaystackError) {
    return error.status === 429 || error.status >= 500;
  }
  return error instanceof TypeError;
}

async function runJob(
  deps: JobDeps,
  job: PaystackJob,
  tally: Tally,
): Promise<JobOutcome> {
  try {
    return job.unit === "payments"
      ? await paymentsJob(deps, job)
      : await payoutsJob(deps, job, tally);
  } catch (error) {
    if (passing(error)) {
      deps.log(`[queue] job ${job.msgId}: ${messageOf(error)} (again later)`);
      return { retry: true };
    }
    const who =
      job.unit === "payments" ? "payments" : (job.subaccount ?? "none");
    const line = `[${job.unit}] ${who}: ${messageOf(error)}`;
    deps.log(line);
    return { problems: [line] };
  }
}

/**
 * Paystack's payments of a slice, an hour wider on each side, handed back
 * to be compared. Not read (Paystack refused): the slice is recorded as
 * not compared, never as matching.
 */
async function paymentsJob(
  deps: JobDeps,
  job: PaystackJob,
): Promise<JobOutcome> {
  if (!job.from || !job.to) {
    return { problems: [`[payments] job ${job.msgId} has no window`] };
  }
  const from = Date.parse(job.from) - CHECK_MARGIN_MS;
  const to = Math.min(Date.parse(job.to) + CHECK_MARGIN_MS, deps.now());
  const transactions = await listTransactions(deps.paystack, {
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
  });
  return { problems: [], transactions };
}

/**
 * The payouts of DriveRush or one school since PAYOUT_DAYS ago: each
 * recorded once (its payments' references read when it is paid), a payout
 * already recorded as paid left alone. A school's are asked for by its
 * subaccount's number (Paystack filters payouts by it, not by the `ACCT_`
 * code), and a list holding another payee's payouts is refused: Paystack
 * ignored the filter. DriveRush's job also reads Paystack's balance.
 */
async function payoutsJob(
  deps: JobDeps,
  job: PaystackJob,
  tally: Tally,
): Promise<JobOutcome> {
  const label = job.subaccount ?? "none";
  const problems: string[] = [];
  let filter = "none";
  if (job.schoolId) {
    if (!job.subaccount) return { problems };
    filter =
      job.subaccountNumber ?? (await subaccountNumber(deps, job.subaccount));
  }
  const payouts = await listSettlements(deps.paystack, {
    subaccount: filter,
    from: nairobiDaysAgo(deps.now(), PAYOUT_DAYS),
  });
  const ids = payouts.map((p) => p.id);
  const elsewhere = ids.length
    ? await deps.settlementsElsewhere(ids, job.schoolId)
    : [];
  if (elsewhere.length) {
    const line = `[payouts] ${label}: Paystack answered another payee's payouts (${elsewhere.join(", ")}); none recorded`;
    deps.log(line);
    return { problems: [line] };
  }
  const known = new Set(ids.length ? await deps.recordedSettlements(ids) : []);
  for (const payout of payouts) {
    if (known.has(payout.id)) {
      tally.known += 1;
      continue;
    }
    let paymentRefs: string[] = [];
    if (payout.status === "success") {
      try {
        paymentRefs = await settlementReferences(deps.paystack, payout.id, {
          school: Boolean(job.schoolId),
        });
      } catch (error) {
        // Recorded without them: the check against its sales waits.
        deps.log(`[payouts] ${payout.id} references: ${messageOf(error)}`);
      }
    }
    const refused = await deps.recordSettlement({
      paystackId: payout.id,
      subaccount: job.subaccount ?? "",
      amountKes: payout.amountKes,
      feesKes: payout.feesKes,
      settledOn: payout.settledOn,
      status: payout.status,
      paymentRefs,
      raw: toJson(payout.raw),
    });
    if (refused === null) tally.imported += 1;
    else {
      const line = `[payouts] ${payout.id}: ${refused}`;
      deps.log(line);
      problems.push(line);
    }
  }
  if (job.schoolId) return { problems };
  let balance: number | null = null;
  try {
    balance = await fetchBalance(deps.paystack);
  } catch (error) {
    deps.log(`[check] balance: ${messageOf(error)}`);
  }
  return { problems, balance_kes: balance };
}

/** A subaccount's number at Paystack, which its payouts are filed under. */
async function subaccountNumber(deps: JobDeps, code: string): Promise<string> {
  const state = await fetchSubaccount(deps.paystack, code);
  const id =
    state.id === null || state.id === undefined ? "" : String(state.id);
  if (!/^\d+$/.test(id)) throw new Error(`no number for ${code}`);
  // Kept, so the next run asks Paystack one thing for this school.
  try {
    await deps.rememberNumber(code, id);
  } catch (error) {
    deps.log(`[payouts] ${code} number not kept: ${messageOf(error)}`);
  }
  return id;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
