/**
 * The site's changes that need Paystack (owner, 2026-12-09: the Paystack key
 * lives only in Supabase): a learner's checkout, a school's bank (sent by
 * the owner, set by su, reviewed by staff) and su's refund. Each runs as
 * the person whose session called it: their database calls go through RLS
 * and the functions' own checks, and Paystack is asked only once the
 * database has said yes (or, for a new subaccount, once the caller is shown
 * to be allowed). The service role does only what the database gives no
 * client: the school's subaccount, the checkout's split, a failed try.
 *
 * Pure: every database and Paystack call is injected (`ChangeDeps`), so
 * `deno test` covers each flow without the network.
 */
import type {
  BankRequest,
  BankReview,
  BankSet,
  BankStatusRequest,
  BankStatusResult,
  ChangeRefusal,
  ChangeResult,
  CheckoutRequest,
  CheckoutResult,
  RefundRequest,
  SplitSyncRequest,
} from "../_shared/contracts/payments.ts";
import type { Json } from "../_shared/database.types.ts";
import type {
  InitializeInput,
  KenyanBank,
  SubaccountInput,
  SubaccountState,
} from "../_shared/paystack/client.ts";
import { PaystackError } from "../_shared/paystack/client.ts";
import { type SplitDeps, syncSplits } from "./split.ts";

/** A database refusal, thrown by a dep: said back to the site as is. */
export class Refused extends Error {
  constructor(readonly refusal: ChangeRefusal) {
    super(refusal.message);
  }
}

/** Who called, from their verified session (`role`: the `user_role` claim). */
export type Caller = { userId: string; role: string };

/**
 * The token's platform roles (`custom_access_token_hook`): routing only, as
 * on the site (`app/database/auth/roles.ts`); the database checks
 * `user_roles` itself.
 */
const isSu = (caller: Caller) => caller.role === "driverush_su";
const isStaff = (caller: Caller) =>
  caller.role === "driverush_su" || caller.role === "driverush_admin";

export type StartedCheckout = {
  payment_id: string;
  reference: string;
  amount_kes: number;
  email: string;
  school_id: string | null;
  school_name: string | null;
  checkout_url: string | null;
};

export type SchoolContact = {
  schoolName: string;
  email: string | null;
  name: string | null;
  phone: string | null;
};

export type ChangeDeps = {
  /** The site's address (SITE_URL), for Paystack's way back. */
  siteUrl: string;
  paystack: {
    initialize: (
      input: InitializeInput,
    ) => Promise<{ authorization_url: string }>;
    createSubaccount: (
      input: SubaccountInput,
    ) => Promise<{ subaccount_code: string }>;
    fetchSubaccount: (code: string) => Promise<SubaccountState>;
    deactivate: (code: string) => Promise<unknown>;
    refund: (reference: string) => Promise<unknown>;
    /** The subaccount's split: DriveRush's percentage (the deal). */
    setSplit: SplitDeps["setSplit"];
  };
  /** As the caller (RLS and the functions' checks). Refusals throw `Refused`. */
  asCaller: {
    startCheckout: (input: CheckoutRequest) => Promise<StartedCheckout>;
    schoolRole: (schoolId: string) => Promise<string | null>;
    bankWaiting: (schoolId: string) => Promise<boolean>;
    setSchoolPayments: (input: {
      schoolId: string;
      code: string;
      subaccountCode: string;
      bankLabel: string;
      accountName: string;
    }) => Promise<string | null>;
    reviewBank: (input: BankReview) => Promise<string | null>;
    refundReference: (paymentId: string) => Promise<string | null>;
    /** The school's live or waiting subaccount code (RLS: owner or staff). */
    bankCodeOf: (
      schoolId: string,
      which: "live" | "pending",
    ) => Promise<string | null>;
  };
  /** With the service role: what no client may do. */
  service: {
    banks: () => Promise<KenyanBank[]>;
    /** The school's name and its owner's contact, for Paystack's dashboard. */
    schoolContact: (schoolId: string) => Promise<SchoolContact>;
    /** The school's deal today (`school_deal_percent`), a new subaccount's split. */
    dealPercent: (schoolId: string) => Promise<number>;
    splitsDue: SplitDeps["splitsDue"];
    recordSplit: SplitDeps["recordSplit"];
    subaccountOf: (schoolId: string) => Promise<string | null>;
    shareOf: (reference: string) => Promise<number>;
    recordCheckoutUrl: (reference: string, url: string) => Promise<void>;
    failPayment: (reference: string, raw: Json) => Promise<void>;
    /** The owner's bank, recorded (the function checks the owner again). */
    requestBank: (input: {
      schoolId: string;
      actorId: string;
      subaccountCode: string;
      bankLabel: string;
      accountName: string;
    }) => Promise<string | null>;
  };
  log: (line: string) => void;
};

const done = (): ChangeResult => ({ ok: true });
const refused = (refusal: ChangeRefusal) => ({ ok: false as const, refusal });

/** Paystack refused (with what it said) or did not answer. */
function paystackRefusal(error: unknown): ChangeRefusal {
  return error instanceof PaystackError
    ? { message: "paystack", detail: error.message.slice(0, 500) }
    : { message: "paystack" };
}

const isLoopback = (url: URL) =>
  url.protocol === "http:" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

/**
 * Paystack's way back: `/pass/done` on the site. The origin the site sent
 * must be SITE_URL's; a loopback one only when SITE_URL is loopback too
 * (the local dev server and the end-to-end one run on different ports).
 */
export function callbackFor(
  origin: string,
  siteUrl: string,
  level?: string,
): string | null {
  const given = new URL(origin);
  const site = new URL(siteUrl);
  const allowed =
    given.origin === site.origin || (isLoopback(site) && isLoopback(given));
  if (!allowed) return null;
  const url = new URL("/pass/done", given.origin);
  if (level) url.searchParams.set("level", level);
  return url.toString();
}

/** "Equity Bank ••4321": what the school's team sees. */
export function bankLabel(
  banks: KenyanBank[],
  bankCode: string,
  account: string,
): string {
  const name = banks.find((b) => b.code === bankCode)?.name ?? "Bank";
  return `${name} ••${account.slice(-4)}`;
}

/** Switches an old subaccount off on Paystack; best effort, logged. */
async function switchOff(deps: ChangeDeps, code: string | null | undefined) {
  if (!code || code.startsWith("ACCT_demo_")) return;
  try {
    await deps.paystack.deactivate(code);
  } catch (error) {
    deps.log(
      `[payments] could not switch off ${code}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * The school's live subaccount brought to its deal's split, once a bank
 * goes live or the deal changed. The change itself is done either way:
 * a split Paystack refused is logged, and the daily job tries again.
 */
function splitInStep(deps: ChangeDeps, schoolId: string) {
  return syncSplits(
    {
      setSplit: deps.paystack.setSplit,
      splitsDue: deps.service.splitsDue,
      recordSplit: deps.service.recordSplit,
      log: deps.log,
    },
    schoolId,
  );
}

/** Runs a change; a database refusal comes back as the answer. */
async function refusalsAnswered<T>(
  run: () => Promise<T>,
): Promise<T | { ok: false; refusal: ChangeRefusal }> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Refused) return refused(error.refusal);
    throw error;
  }
}

/** The learner's checkout: a pending payment, then Paystack's page. */
export function checkout(
  request: CheckoutRequest,
  deps: ChangeDeps,
): Promise<CheckoutResult> {
  return refusalsAnswered(async () => {
    const callbackUrl = callbackFor(
      request.origin,
      deps.siteUrl,
      request.level || undefined,
    );
    if (!callbackUrl) return refused({ message: "origin" });
    const started = await deps.asCaller.startCheckout(request);
    // A try of the last 30 minutes still waiting: back to its page.
    if (started.checkout_url) {
      return {
        ok: true,
        url: started.checkout_url,
        reference: started.reference,
      };
    }
    let split: InitializeInput["split"];
    if (started.school_id) {
      const subaccount = await deps.service.subaccountOf(started.school_id);
      if (!subaccount) {
        await deps.service.failPayment(started.reference, {
          why: "no subaccount",
        });
        return refused({ message: "no_subaccount" });
      }
      split = {
        subaccount,
        driverushShareKes: await deps.service.shareOf(started.reference),
      };
    }
    try {
      const page = await deps.paystack.initialize({
        email: started.email,
        amountKes: started.amount_kes,
        reference: started.reference,
        callbackUrl,
        metadata: {
          payment_id: started.payment_id,
          plan: request.plan,
          school: started.school_name,
        },
        ...(split ? { split } : {}),
      });
      await deps.service.recordCheckoutUrl(
        started.reference,
        page.authorization_url,
      );
      return {
        ok: true,
        url: page.authorization_url,
        reference: started.reference,
      };
    } catch (error) {
      await deps.service.failPayment(started.reference, {
        why: "initialize failed",
        message: error instanceof Error ? error.message : String(error),
      });
      deps.log(
        `[payments] checkout not started: ${error instanceof Error ? error.message : String(error)}`,
      );
      return refused(paystackRefusal(error));
    }
  });
}

/**
 * A new subaccount for the bank, or a refusal: a bank not on Paystack's
 * list (the picker offers only those) is refused before Paystack is asked.
 * Paystack's dashboard shows it under the school's name, with its owner's
 * contact and our ids, for whoever verifies it there.
 */
async function subaccountFor(
  bank: { schoolId: string; bankCode: string; accountNumber: string },
  source: "bank-request" | "bank-set",
  caller: Caller,
  deps: ChangeDeps,
): Promise<
  | { ok: true; code: string; label: string }
  | { ok: false; refusal: ChangeRefusal }
> {
  const banks = await deps.service.banks();
  if (!banks.some((b) => b.code === bank.bankCode)) {
    return { ok: false, refusal: { message: "unknown_bank" } };
  }
  const [contact, percent] = await Promise.all([
    deps.service.schoolContact(bank.schoolId),
    deps.service.dealPercent(bank.schoolId),
  ]);
  try {
    const made = await deps.paystack.createSubaccount({
      businessName: contact.schoolName,
      bankCode: bank.bankCode,
      accountNumber: bank.accountNumber,
      description: "DriveRush school pass payouts",
      contactEmail: contact.email,
      contactName: contact.name,
      contactPhone: contact.phone,
      percent,
      metadata: {
        school_id: bank.schoolId,
        sent_by: caller.userId,
        source,
      },
    });
    return {
      ok: true,
      code: made.subaccount_code,
      label: bankLabel(banks, bank.bankCode, bank.accountNumber),
    };
  } catch (error) {
    return { ok: false, refusal: paystackRefusal(error) };
  }
}

/**
 * The owner sends their bank for DriveRush's check. The owner gate and the
 * one-waiting-bank rule come first, so Paystack makes a subaccount only for
 * a request the database will take (it checks both again).
 */
export function requestBank(
  caller: Caller,
  request: BankRequest,
  deps: ChangeDeps,
): Promise<ChangeResult> {
  return refusalsAnswered(async () => {
    if ((await deps.asCaller.schoolRole(request.schoolId)) !== "owner") {
      return refused({ message: "forbidden", code: "42501" });
    }
    if (await deps.asCaller.bankWaiting(request.schoolId)) {
      return refused({ message: "bank_waiting" });
    }
    const made = await subaccountFor(request, "bank-request", caller, deps);
    if (!made.ok) return refused(made.refusal);
    let replaced: string | null;
    try {
      replaced = await deps.service.requestBank({
        schoolId: request.schoolId,
        actorId: caller.userId,
        subaccountCode: made.code,
        bankLabel: made.label,
        accountName: request.accountName,
      });
    } catch (error) {
      await switchOff(deps, made.code);
      throw error;
    }
    await switchOff(deps, replaced);
    return done();
  });
}

/**
 * su sets a school's bank directly. Only su (the session's role first, so
 * Paystack is not asked for anyone else; the database refuses too).
 */
export function setBank(
  caller: Caller,
  request: BankSet,
  deps: ChangeDeps,
): Promise<ChangeResult> {
  return refusalsAnswered(async () => {
    if (!isSu(caller)) return refused({ message: "forbidden", code: "42501" });
    const made = await subaccountFor(request, "bank-set", caller, deps);
    if (!made.ok) return refused(made.refusal);
    let replaced: string | null;
    try {
      replaced = await deps.asCaller.setSchoolPayments({
        schoolId: request.schoolId,
        code: request.code,
        subaccountCode: made.code,
        bankLabel: made.label,
        accountName: request.accountName,
      });
    } catch (error) {
      await switchOff(deps, made.code);
      throw error;
    }
    await switchOff(deps, replaced);
    await splitInStep(deps, request.schoolId);
    return done();
  });
}

/**
 * Staff approve or turn down the owner's bank; the one let go is switched
 * off, and an approved one is brought to the school's deal.
 */
export function reviewBank(
  request: BankReview,
  deps: ChangeDeps,
): Promise<ChangeResult> {
  return refusalsAnswered(async () => {
    await switchOff(deps, await deps.asCaller.reviewBank(request));
    if (request.approve) await splitInStep(deps, request.schoolId);
    return done();
  });
}

/**
 * Staff, after a deal change (or to try again): the school's split on
 * Paystack brought to its deal. A deal that starts later is set by the
 * daily job on its first day. Paystack refusing is said back.
 */
export function syncSplit(
  caller: Caller,
  request: SplitSyncRequest,
  deps: ChangeDeps,
): Promise<ChangeResult> {
  return refusalsAnswered(async () => {
    if (!isStaff(caller)) {
      return refused({ message: "forbidden", code: "42501" });
    }
    const tally = await splitInStep(deps, request.schoolId);
    return tally.failed > 0 ? refused({ message: "paystack" }) : done();
  });
}

/** A demo school's made-up code: Paystack has never heard of it. */
const DEMO_STATE: Omit<BankStatusResult & { ok: true }, "ok"> = {
  bankName: "Demo bank",
  accountLast4: "4321",
  accountName: null,
  isVerified: false,
  active: true,
  splitPercent: null,
};

/**
 * Staff: what Paystack holds for a school's live or waiting bank, for the
 * console's check (warn, never block: owner, 2026-12-10). Only the last
 * four digits leave the function. A demo code answers a fixed state.
 */
export function bankStatus(
  caller: Caller,
  request: BankStatusRequest,
  deps: ChangeDeps,
): Promise<BankStatusResult> {
  return refusalsAnswered(async () => {
    if (!isStaff(caller)) {
      return refused({ message: "forbidden", code: "42501" });
    }
    const code = await deps.asCaller.bankCodeOf(
      request.schoolId,
      request.which,
    );
    if (!code) return refused({ message: "not_found" });
    if (code.startsWith("ACCT_demo_"))
      return { ok: true as const, ...DEMO_STATE };
    try {
      const state = await deps.paystack.fetchSubaccount(code);
      return {
        ok: true as const,
        bankName: state.settlement_bank ?? null,
        accountLast4: state.account_number
          ? state.account_number.slice(-4)
          : null,
        accountName: state.account_name?.trim() || null,
        isVerified: state.is_verified === true,
        active: state.active !== false,
        splitPercent: state.percentage_charge ?? null,
      };
    } catch (error) {
      return refused(paystackRefusal(error));
    }
  });
}

/**
 * su refunds a settled payment of DriveRush's own pass: the database says
 * whether it may be refunded (and gives Paystack's reference only then);
 * the pass ends once Paystack confirms (`refund.processed`, /webhook).
 */
export function refund(
  request: RefundRequest,
  deps: ChangeDeps,
): Promise<ChangeResult> {
  return refusalsAnswered(async () => {
    const reference = await deps.asCaller.refundReference(request.paymentId);
    if (!reference) return refused({ message: "not_refundable" });
    try {
      await deps.paystack.refund(reference);
    } catch (error) {
      return refused(paystackRefusal(error));
    }
    return done();
  });
}
