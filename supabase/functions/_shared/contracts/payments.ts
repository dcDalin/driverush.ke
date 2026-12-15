/**
 * What the Edge Function `payments` takes and answers, route by route
 * (owner, 2026-12-09): one zod schema each, used by the function to check
 * what comes in and by every caller (the site, the end-to-end tests) to read
 * what comes back. pg_cron's calls send the jobs body as JSON; Paystack
 * calls /webhook; the site calls the rest with the person's own session.
 */
import { z } from "zod";

// ── /jobs (pg_cron, with the jobs secret) ─────────────────────────────

/**
 * reconcile: pending payments due a check, then the subaccounts' sweep;
 * daily: Paystack's Kenyan banks for the bank forms; queue: work through
 * the jobs of the check against Paystack (owner, 2026-12-16: hourly, as
 * queued jobs, ledger/functions/paystack_runs.sql); check: start a check
 * now and work through its jobs in the same call (the end-to-end tests);
 * paystack: the schools the database marked for Paystack (a change it
 * shows: a deal, a bank, a name, the owner's contact).
 */
export const JobsRequest = z.discriminatedUnion("task", [
  z.object({ task: z.literal("reconcile") }).strict(),
  z.object({ task: z.literal("daily") }).strict(),
  z.object({ task: z.literal("queue") }).strict(),
  z.object({ task: z.literal("check") }).strict(),
  z.object({ task: z.literal("paystack") }).strict(),
]);
export type JobsRequest = z.infer<typeof JobsRequest>;

/** The schools' subaccounts put in step with the database (paystack-sync.ts). */
export const SubaccountTally = z.object({
  checked: z.number().int().nonnegative(),
  fixed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  found: z.number().int().nonnegative(),
});
export type SubaccountTally = z.infer<typeof SubaccountTally>;

export const ReconcileResult = z.object({
  task: z.literal("reconcile"),
  checked: z.number().int().nonnegative(),
  paid: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  waiting: z.number().int().nonnegative(),
  problems: z.number().int().nonnegative(),
  subaccounts: SubaccountTally,
});
export type ReconcileResult = z.infer<typeof ReconcileResult>;

export const DailyResult = z.object({
  task: z.literal("daily"),
  /** Paystack's Kenyan banks the bank forms now list (0: not refreshed). */
  banks: z.number().int().nonnegative(),
  problems: z.number().int().nonnegative(),
});
export type DailyResult = z.infer<typeof DailyResult>;

/** One call's share of a check's jobs. */
export const QueueResult = z.object({
  task: z.literal("queue"),
  /** Jobs done (each finished, given back to retry, or left to its timeout). */
  jobs: z.number().int().nonnegative(),
  /** Payouts recorded or brought up to date. */
  imported: z.number().int().nonnegative(),
  /** Payouts already recorded as paid out, left alone. */
  known: z.number().int().nonnegative(),
  /** Jobs given back because Paystack asked to slow down or did not answer. */
  retried: z.number().int().nonnegative(),
  problems: z.number().int().nonnegative(),
  /** Stopped with jobs left: the next call was woken. */
  more: z.boolean(),
});
export type QueueResult = z.infer<typeof QueueResult>;

/** A check started now and worked through in the same call. */
export const CheckResult = QueueResult.extend({
  task: z.literal("check"),
  /** A check is running (false where the jobs cannot call the function). */
  started: z.boolean(),
});
export type CheckResult = z.infer<typeof CheckResult>;

export const PaystackSyncResult = SubaccountTally.extend({
  task: z.literal("paystack"),
  /** Schools that were marked. */
  schools: z.number().int().nonnegative(),
});
export type PaystackSyncResult = z.infer<typeof PaystackSyncResult>;

export const JobsResult = z.discriminatedUnion("task", [
  ReconcileResult,
  DailyResult,
  QueueResult,
  CheckResult,
  PaystackSyncResult,
]);
export type JobsResult = z.infer<typeof JobsResult>;

// ── /confirm (the return page, as the learner) ────────────────────────

/** Our payment references: dr_ then letters, digits and underscores. */
export const PaymentReference = z.string().regex(/^dr_[A-Za-z0-9_]{1,64}$/);

export const ConfirmRequest = z
  .object({ reference: PaymentReference })
  .strict();
export type ConfirmRequest = z.infer<typeof ConfirmRequest>;

/**
 * How the learner's payment stands once Paystack was asked: paid (the pass
 * runs), failed (try again), waiting (Paystack has not decided, or could not
 * be asked), problem (paid, but our side refused it: staff look), refunded.
 */
export const ConfirmResult = z.object({
  outcome: z.enum(["paid", "failed", "waiting", "problem", "refunded"]),
});
export type ConfirmResult = z.infer<typeof ConfirmResult>;

// ── The site's changes, each with the person's own session ────────────

/**
 * Why a change did not happen, for the site to say in its own words: a
 * database refusal (its message and code, as `reasonFor` reads them), or
 * `paystack` (Paystack refused, with what it said, or did not answer).
 */
export const ChangeRefusal = z.object({
  message: z.string().max(500),
  code: z.string().max(10).optional(),
  /** What Paystack said, when it refused. */
  detail: z.string().max(500).optional(),
});
export type ChangeRefusal = z.infer<typeof ChangeRefusal>;

/** Every change route's answer: done, or refused and why. */
export const ChangeResult = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), refusal: ChangeRefusal }),
]);
export type ChangeResult = z.infer<typeof ChangeResult>;

const Id = z.uuid();
const Optional = <T extends z.ZodType>(schema: T) =>
  z.union([z.literal(""), schema]).optional();

/**
 * /checkout (the learner): the pass they chose, and the site's origin for
 * Paystack's way back (the function's SITE_URL; any loopback origin only
 * when SITE_URL is one too, for the local stacks).
 */
export const CheckoutRequest = z
  .object({
    plan: z.enum(["learner_pass", "learner_pass_3m", "school_pass"]),
    linkId: Optional(Id),
    schoolCode: Optional(z.string().trim().min(2).max(20)),
    branchId: Optional(Id),
    /** The level to go back to once paid (`/pass/done?level=`). */
    level: Optional(z.string().max(80)),
    origin: z.url(),
  })
  .strict();
export type CheckoutRequest = z.infer<typeof CheckoutRequest>;

export const CheckoutResult = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), url: z.url(), reference: PaymentReference }),
  z.object({ ok: z.literal(false), refusal: ChangeRefusal }),
]);
export type CheckoutResult = z.infer<typeof CheckoutResult>;

/** A Kenyan bank account, as the school's bank letter gives it. */
const BankAccount = {
  bankCode: z.string().trim().min(1).max(20),
  /** Spaces and dashes as typed or pasted are dropped. */
  accountNumber: z
    .string()
    .transform((raw) => raw.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^[0-9]{6,20}$/)),
  accountName: z.string().trim().min(2).max(100),
};

/** /bank-request (the school's owner): their bank, for DriveRush's check. */
export const BankRequest = z.object({ schoolId: Id, ...BankAccount }).strict();
export type BankRequest = z.infer<typeof BankRequest>;

/** /bank-status (DriveRush staff): what Paystack holds for a school's bank. */
export const BankStatusRequest = z
  .object({ schoolId: Id, which: z.enum(["live", "pending"]) })
  .strict();
export type BankStatusRequest = z.infer<typeof BankStatusRequest>;

/**
 * Paystack's side of a school's bank: its bank's name, the last four
 * digits, the name on the account if Paystack has one (Kenya often has
 * none), and whether someone verified it on Paystack's dashboard (the
 * first payout waits for that).
 */
export const BankStatusResult = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    bankName: z.string().nullable(),
    accountLast4: z.string().max(4).nullable(),
    accountName: z.string().nullable(),
    isVerified: z.boolean(),
    active: z.boolean(),
    /**
     * The split Paystack holds on the subaccount (its percentage_charge:
     * DriveRush's percentage), null when Paystack did not say.
     */
    splitPercent: z.number().min(0).max(100).nullable(),
  }),
  z.object({ ok: z.literal(false), refusal: ChangeRefusal }),
]);
export type BankStatusResult = z.infer<typeof BankStatusResult>;

/** /bank-set (DriveRush su): a school's bank and code, live at once. */
export const BankSet = z
  .object({
    schoolId: Id,
    code: z.string().trim().min(2).max(20),
    ...BankAccount,
  })
  .strict();
export type BankSet = z.infer<typeof BankSet>;

/** /bank-review (DriveRush staff): the owner's bank, approved or not. */
export const BankReview = z
  .object({
    schoolId: Id,
    approve: z.boolean(),
    note: z.string().max(500).nullable(),
  })
  .strict();
export type BankReview = z.infer<typeof BankReview>;

/**
 * /split-sync (DriveRush staff): bring every subaccount of the school in
 * step on Paystack (split, on or off, details), as paystack-sync.ts does.
 */
export const SplitSyncRequest = z.object({ schoolId: Id }).strict();
export type SplitSyncRequest = z.infer<typeof SplitSyncRequest>;

/** /refund (DriveRush su): a settled payment of DriveRush's own pass. */
export const RefundRequest = z.object({ paymentId: Id }).strict();
export type RefundRequest = z.infer<typeof RefundRequest>;

// ── /webhook (Paystack, signed) answers with a status and no body ─────

/** Every refusal the function gives: a word, never a detail. */
export const Refusal = z.object({
  error: z.enum(["method", "unauthorised", "body", "not_found", "settings"]),
});
export type Refusal = z.infer<typeof Refusal>;
