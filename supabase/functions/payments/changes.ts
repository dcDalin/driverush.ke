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
  SubaccountDetails,
  SubaccountState,
} from "../_shared/paystack/client.ts";
import { PaystackError } from "../_shared/paystack/client.ts";
import {
  detailsOf,
  isMadeUp,
  type SyncDeps,
  syncSchool,
} from "./paystack-sync.ts";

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

/** `paystack_school_details`: what Paystack's dashboard shows of a school. */
export type SchoolDetails = {
  business_name: string;
  contact_email: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  school_code: string | null;
  percent: number;
};

export type ChangeDeps = {
  /** The site's address (SITE_URL), for Paystack's way back. */
  siteUrl: string;
  paystack: {
    initialize: (
      input: InitializeInput,
    ) => Promise<{ authorization_url: string }>;
    createSubaccount: (input: {
      bankCode: string;
      accountNumber: string;
      details: SubaccountDetails;
    }) => Promise<{ subaccount_code: string }>;
    fetchSubaccount: (code: string) => Promise<SubaccountState>;
    refund: (reference: string) => Promise<unknown>;
  };
  /** The school's subaccounts put in step (paystack-sync.ts), service role. */
  sync: Omit<SyncDeps, "log" | "now">;
  /** As the caller (RLS and the functions' checks). Refusals throw `Refused`. */
  asCaller: {
    startCheckout: (input: CheckoutRequest) => Promise<StartedCheckout>;
    schoolRole: (schoolId: string) => Promise<string | null>;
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
    /** What a new subaccount is made with (`paystack_school_details`). */
    schoolDetails: (schoolId: string) => Promise<SchoolDetails>;
    /** `record_school_subaccount`: every subaccount made is kept at once. */
    recordSubaccount: (input: {
      schoolId: string;
      code: string;
      source: "bank-request" | "bank-set";
      by: string;
    }) => Promise<void>;
    subaccountOf: (schoolId: string) => Promise<string | null>;
    shareOf: (reference: string) => Promise<number>;
    recordCheckoutUrl: (reference: string, url: string) => Promise<void>;
    failPayment: (reference: string, raw: Json) => Promise<void>;
    /**
     * Why the owner may not send a bank now (`bank_too_soon`,
     * `bank_limit`; owner, 2026-12-19), or null: asked before Paystack
     * makes a subaccount.
     */
    bankSendBlocked: (schoolId: string) => Promise<string | null>;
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

/**
 * The school's subaccounts put as the database now says (the deal's split,
 * the replaced one switched off, the details): after each bank change, and
 * for staff on demand. The change itself is done either way: one Paystack
 * refused is logged and recorded, and the quarter-hour sweep tries again.
 */
function inStep(deps: ChangeDeps, schoolId: string) {
  return syncSchool(
    { ...deps.sync, now: () => Date.now(), log: deps.log },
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
 * Made with everything DriveRush says it is (the school's name, its
 * owner's contact, the deal's split, our ids for whoever verifies it on
 * Paystack's dashboard) and recorded at once, so even one whose change the
 * database then refuses is known and switched off. Never a bank edited in
 * place: each bank is its own subaccount, checked before it goes live.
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
  const school = await deps.service.schoolDetails(bank.schoolId);
  const details = detailsOf({
    school_id: bank.schoolId,
    role: source === "bank-set" ? "live" : "pending",
    want_active: true,
    ...school,
  });
  let made: { subaccount_code: string };
  try {
    made = await deps.paystack.createSubaccount({
      bankCode: bank.bankCode,
      accountNumber: bank.accountNumber,
      details,
    });
  } catch (error) {
    return { ok: false, refusal: paystackRefusal(error) };
  }
  try {
    await deps.service.recordSubaccount({
      schoolId: bank.schoolId,
      code: made.subaccount_code,
      source,
      by: caller.userId,
    });
  } catch (error) {
    // The sweep finds it by the school's id in its metadata and records it.
    deps.log(
      `[payments] ${made.subaccount_code} not recorded: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return {
    ok: true,
    code: made.subaccount_code,
    label: bankLabel(banks, bank.bankCode, bank.accountNumber),
  };
}

/**
 * The owner sends their bank for DriveRush's check, or another in place of
 * one still waiting (owner, 2026-12-11: a waiting bank is replaced). The
 * owner gate and the bank rules come first (a live bank stays 30 days, 3
 * sends in 30 days; owner, 2026-12-19), so Paystack makes a subaccount only
 * for a request the database will take (it checks both again).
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
    const blocked = await deps.service.bankSendBlocked(request.schoolId);
    if (blocked) return refused({ message: blocked, code: "P0001" });
    const made = await subaccountFor(request, "bank-request", caller, deps);
    if (!made.ok) return refused(made.refusal);
    try {
      await deps.service.requestBank({
        schoolId: request.schoolId,
        actorId: caller.userId,
        subaccountCode: made.code,
        bankLabel: made.label,
        accountName: request.accountName,
      });
    } finally {
      // Taken: the one it replaced switched off. Refused: this one.
      await inStep(deps, request.schoolId);
    }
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
    try {
      await deps.asCaller.setSchoolPayments({
        schoolId: request.schoolId,
        code: request.code,
        subaccountCode: made.code,
        bankLabel: made.label,
        accountName: request.accountName,
      });
    } finally {
      await inStep(deps, request.schoolId);
    }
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
    await deps.asCaller.reviewBank(request);
    await inStep(deps, request.schoolId);
    return done();
  });
}

/**
 * Staff, to see it done now (or try again): the school's subaccounts on
 * Paystack put as the database says. A deal change needs no call (the
 * database wakes the function itself); a deal that starts later is put in
 * by the quarter-hour sweep on its first day. Paystack refusing is said back.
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
    const tally = await inStep(deps, request.schoolId);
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
    if (isMadeUp(code)) return { ok: true as const, ...DEMO_STATE };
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
