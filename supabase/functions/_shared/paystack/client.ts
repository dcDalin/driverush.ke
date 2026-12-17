/**
 * The few Paystack calls DriveRush makes, over plain fetch (no SDK), all of
 * them from the Edge Function `payments` (owner, 2026-12-09: the key lives
 * only in Supabase). Plain TypeScript, no `node:*` and no Buffer (the
 * webhook signature is checked with Web Crypto), so the route tests run it
 * in Node too.
 *
 * Money flow: a learner pays on Paystack's checkout page (M-PESA prompt or
 * card). A school pass carries the school's subaccount and a
 * `transaction_charge` in shillings (DriveRush's cut: the school's deal, a
 * percentage of its price rounded down, owner 2026-12-06, plus the
 * self-enrolment fee less its Paystack cover for a learner who joined by
 * themselves; fixed by `start_pass_checkout`), so Paystack splits the payment
 * at source and settles the school's share to the school's bank itself.
 * `bearer: "subaccount"` (owner, 2026-11-26): the school's share pays
 * Paystack's fee, so DriveRush always receives its whole share, whatever price
 * the school sets. DriveRush never holds a school's money.
 *
 * Amounts: callers speak whole shillings; Paystack speaks subunits (KES x 100).
 * Access is granted only after `verifyTransaction` says "success" for the
 * amount we asked for, from the webhook (`charge.success`), the return page
 * or the reconcile job, whichever comes first; settling is idempotent in the
 * database.
 */
import { z } from "zod";

import { sameBytes } from "../email-token.ts";

export const PAYSTACK_API = "https://api.paystack.co";

/** Hosts a stand-in Paystack may answer on: this computer, or it seen from Docker. */
const LOCAL_HOSTS = ["127.0.0.1", "localhost", "[::1]", "host.docker.internal"];

/**
 * Paystack's address. A different `base` points the tests and local
 * development at the stand-in (`e2e/support/fake-paystack.ts`); it is
 * honoured only for a plain-http address on this computer, so no setting
 * can send a secret key anywhere else.
 */
export function paystackBase(base: string | undefined): string {
  if (!base || base === PAYSTACK_API) return PAYSTACK_API;
  try {
    const url = new URL(base);
    if (url.protocol === "http:" && LOCAL_HOSTS.includes(url.hostname)) {
      return url.origin;
    }
  } catch {
    // fall through
  }
  return PAYSTACK_API;
}

type Fetch = typeof fetch;

export type PaystackConfig = {
  secretKey: string;
  /** Paystack's address (`paystackBase`); Paystack itself when left out. */
  base?: string;
  fetch?: Fetch;
};

export class PaystackError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "PaystackError";
  }
}

/** Whole shillings to Paystack subunits. */
export function toSubunits(kes: number): number {
  if (!Number.isInteger(kes) || kes < 0) {
    throw new RangeError(`Not a whole, non-negative KES amount: ${kes}`);
  }
  return kes * 100;
}

/** Paystack subunits to shillings (fees can be fractional shillings). */
export function fromSubunits(subunits: number): number {
  return subunits / 100;
}

const envelope = z.object({
  status: z.boolean(),
  message: z.string(),
  data: z.unknown(),
});

async function call<T extends z.ZodType>(
  config: PaystackConfig,
  path: string,
  schema: T,
  init: { method?: "GET" | "POST" | "PUT"; body?: unknown } = {},
): Promise<z.infer<T>> {
  const res = await (config.fetch ?? fetch)(
    `${paystackBase(config.base)}${path}`,
    {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${config.secretKey}`,
        ...(init.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    },
  );
  const json: unknown = await res.json().catch(() => null);
  const message =
    json && typeof json === "object" && "message" in json
      ? String(json.message)
      : `Paystack answered ${res.status}`;
  if (!res.ok) throw new PaystackError(message, res.status);
  const wrapped = envelope.safeParse(json);
  if (!wrapped.success || !wrapped.data.status) {
    throw new PaystackError(message, res.status);
  }
  const parsed = schema.safeParse(wrapped.data.data);
  if (!parsed.success) {
    throw new PaystackError(`Unexpected answer from Paystack: ${message}`, 502);
  }
  return parsed.data;
}

export type InitializeInput = {
  email: string;
  amountKes: number;
  /** Our own reference (the payments row's provider_ref), unique per try. */
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, string | number | null>;
  /**
   * A school pass: the school's subaccount and DriveRush's cut in shillings,
   * worked out by the database at checkout (the school's deal percentage of
   * its price, rounded down).
   */
  split?: { subaccount: string; driverushShareKes: number };
};

const initializeData = z.object({
  authorization_url: z.url(),
  access_code: z.string(),
  reference: z.string(),
});

/** Start a payment on Paystack's checkout page; send the learner to `authorization_url`. */
export function initializeTransaction(
  config: PaystackConfig,
  input: InitializeInput,
) {
  if (input.split && input.split.driverushShareKes >= input.amountKes) {
    throw new RangeError("DriveRush's share must be less than the price.");
  }
  return call(config, "/transaction/initialize", initializeData, {
    method: "POST",
    body: {
      email: input.email,
      amount: toSubunits(input.amountKes),
      currency: "KES",
      reference: input.reference,
      callback_url: input.callbackUrl,
      channels: ["mobile_money", "card"],
      metadata: input.metadata ?? {},
      ...(input.split
        ? {
            subaccount: input.split.subaccount,
            transaction_charge: toSubunits(input.split.driverushShareKes),
            bearer: "subaccount",
          }
        : {}),
    },
  });
}

const verifyData = z.object({
  id: z.number().optional(),
  reference: z.string(),
  status: z.string(),
  amount: z.number(),
  currency: z.string(),
  fees: z.number().nullable().optional(),
  paid_at: z.string().nullable().optional(),
  channel: z.string().nullable().optional(),
  customer: z.object({ email: z.string() }).partial().optional(),
});

export type VerifiedTransaction = {
  /** Paystack's own id for the transaction (refunds are listed by it). */
  id: number | null;
  reference: string;
  /** Paystack's word: "success", "failed", "abandoned", "ongoing", "pending"… */
  status: string;
  succeeded: boolean;
  amountKes: number;
  feeKes: number;
  currency: string;
  channel: string | null;
  raw: z.infer<typeof verifyData>;
};

/** Ask Paystack how a payment ended. Never trust a webhook body or a return URL alone. */
export async function verifyTransaction(
  config: PaystackConfig,
  reference: string,
): Promise<VerifiedTransaction> {
  const data = await call(
    config,
    `/transaction/verify/${encodeURIComponent(reference)}`,
    verifyData,
  );
  return {
    id: data.id ?? null,
    reference: data.reference,
    status: data.status,
    // Paystack's answer must be about the payment we asked about, in KES.
    succeeded:
      data.status === "success" &&
      data.currency === "KES" &&
      data.reference === reference,
    amountKes: fromSubunits(data.amount),
    feeKes: fromSubunits(data.fees ?? 0),
    currency: data.currency,
    channel: data.channel ?? null,
    raw: data,
  };
}

const bankData = z.array(
  z.object({
    name: z.string(),
    code: z.string(),
    type: z.string().nullable().optional(),
    active: z.boolean().optional(),
  }),
);

export type KenyanBank = { name: string; code: string };

/** Banks a school's share can settle to (Kenya cannot resolve account numbers: confirm with the school). */
export async function listKenyanBanks(
  config: PaystackConfig,
): Promise<KenyanBank[]> {
  const banks = await call(
    config,
    "/bank?country=kenya&currency=KES",
    bankData,
  );
  return banks
    .filter((b) => b.active !== false && b.type !== "mobile_money")
    .map((b) => ({ name: b.name, code: b.code }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * What DriveRush keeps in a subaccount's metadata: our ids at the top (how
 * the sweep knows a subaccount is ours) and the same as `custom_fields`,
 * which Paystack's dashboard shows to whoever verifies it there.
 */
export type SubaccountMetadata = {
  schoolId: string;
  school: string;
  /** The school's pass code, for finding it in the console. */
  schoolCode: string | null;
  /** live, pending (waiting for DriveRush's check) or retired. */
  role: string;
};

const ROLE_SAID: Record<string, string> = {
  live: "Live bank",
  pending: "Waiting for DriveRush's check",
  retired: "Replaced, switched off",
};

/** Paystack's metadata for a school's subaccount (a JSON string). */
export function metadataFor(meta: SubaccountMetadata): string {
  return JSON.stringify({
    school_id: meta.schoolId,
    custom_fields: [
      { display_name: "School", variable_name: "school", value: meta.school },
      {
        display_name: "DriveRush school id",
        variable_name: "school_id",
        value: meta.schoolId,
      },
      {
        display_name: "Pass code",
        variable_name: "school_code",
        value: meta.schoolCode ?? "",
      },
      {
        display_name: "DriveRush",
        variable_name: "driverush_role",
        value: ROLE_SAID[meta.role] ?? meta.role,
      },
    ],
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The DriveRush school a subaccount's metadata names, or null: an object
 * or a JSON string, our id at the top or in `custom_fields`. Anything else
 * is not ours (the Paystack business was another's first), and is never
 * touched.
 */
export function schoolIdOf(metadata: unknown): string | null {
  let value = metadata;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const top = record["school_id"];
  if (typeof top === "string" && UUID.test(top)) return top.toLowerCase();
  const fields = record["custom_fields"];
  if (Array.isArray(fields)) {
    for (const field of fields) {
      if (
        field &&
        typeof field === "object" &&
        (field as Record<string, unknown>)["variable_name"] === "school_id"
      ) {
        const found = (field as Record<string, unknown>)["value"];
        if (typeof found === "string" && UUID.test(found)) {
          return found.toLowerCase();
        }
      }
    }
  }
  return null;
}

/**
 * Everything DriveRush says a school's subaccount is, besides its bank:
 * sent whole on every update (Paystack's docs do not mark the name and the
 * description optional there), so nothing is left as someone typed it on
 * Paystack's dashboard.
 */
export type SubaccountDetails = {
  /** The school's name (never the account holder's). */
  businessName: string;
  description: string;
  contactEmail: string | null;
  contactName: string | null;
  contactPhone: string | null;
  /** The school's deal: DriveRush's percentage, Paystack's percentage_charge. */
  percent: number;
  /** On (the school's live or waiting bank) or switched off. */
  active: boolean;
  metadata: SubaccountMetadata;
};

/** The details as Paystack's body: contact fields only when known. */
function detailsBody(details: SubaccountDetails) {
  return {
    business_name: details.businessName,
    description: details.description,
    percentage_charge: details.percent,
    ...(details.contactEmail
      ? { primary_contact_email: details.contactEmail }
      : {}),
    ...(details.contactName
      ? { primary_contact_name: details.contactName }
      : {}),
    ...(details.contactPhone
      ? { primary_contact_phone: details.contactPhone }
      : {}),
    metadata: metadataFor(details.metadata),
  };
}

/** A subaccount as Paystack answers it (fetch, list and update). */
const subaccountState = z
  .object({
    /** Paystack's number for it: the payouts list filters by this, never
     * by the code (its dashboard's `?subaccount=` is the number too). */
    id: z.union([z.number(), z.string()]).nullable().optional(),
    subaccount_code: z.string(),
    business_name: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
    /** The bank's name (Paystack answers the name, not the code). */
    settlement_bank: z.string().nullable().optional(),
    account_number: z.string().nullable().optional(),
    /** Kenya cannot resolve accounts, so this may be empty. */
    account_name: z.string().nullable().optional(),
    /** Fetch and update answer it; the list does not. */
    is_verified: z.boolean().nullable().optional(),
    /** The list answers 1 or 0, fetch and update true or false. */
    active: z
      .union([z.boolean(), z.number()])
      .nullable()
      .optional()
      .transform((v) => (v === null || v === undefined ? v : Boolean(v))),
    /** DriveRush's percentage of each payment, unless a charge overrides it. */
    percentage_charge: z.number().nullable().optional(),
    primary_contact_email: z.string().nullable().optional(),
    primary_contact_name: z.string().nullable().optional(),
    primary_contact_phone: z.string().nullable().optional(),
    metadata: z.unknown().optional(),
  })
  .loose();
export type SubaccountState = z.infer<typeof subaccountState>;

/**
 * A school's subaccount at its bank, made with everything DriveRush says it
 * is (owner, 2026-12-11): the school's deal as its `percentage_charge`, so
 * Paystack's records and emails say the agreed split; the school's name and
 * its owner's contact; our ids in its metadata. Every school pass still
 * sends DriveRush's cut as an exact `transaction_charge`, which overrides
 * the percentage (rounded down to the shilling, the self-enrolment fee on
 * the same charge).
 */
export function createSubaccount(
  config: PaystackConfig,
  input: {
    bankCode: string;
    accountNumber: string;
    details: SubaccountDetails;
  },
) {
  return call(config, "/subaccount", subaccountState, {
    method: "POST",
    body: {
      ...detailsBody(input.details),
      settlement_bank: input.bankCode,
      account_number: input.accountNumber,
    },
  });
}

/**
 * What Paystack holds for a subaccount: its bank, account, split, contact,
 * metadata and whether someone has verified it on Paystack's dashboard (a
 * new subaccount's first payout waits for that, and no API can do it).
 */
export function fetchSubaccount(
  config: PaystackConfig,
  subaccountCode: string,
) {
  return call(
    config,
    `/subaccount/${encodeURIComponent(subaccountCode)}`,
    subaccountState,
  );
}

/**
 * Puts a subaccount as DriveRush says it is: its details, split and whether
 * it is on (Paystack has no delete: a replaced bank is switched off). Never
 * its bank: a new bank is a new subaccount, checked before it goes live.
 * Answers what Paystack now holds, for the caller to check.
 */
export function updateSubaccount(
  config: PaystackConfig,
  subaccountCode: string,
  details: SubaccountDetails,
) {
  return call(
    config,
    `/subaccount/${encodeURIComponent(subaccountCode)}`,
    subaccountState,
    {
      method: "PUT",
      body: { ...detailsBody(details), active: details.active },
    },
  );
}

/** How many subaccounts one page of the list asks for. */
const SUBACCOUNT_PAGE = 100;
/** A runaway guard: 2,000 subaccounts. */
const MAX_SUBACCOUNT_PAGES = 20;

/**
 * Every subaccount on the integration, a page at a time until a short one
 * (Paystack's list: `perPage`, `page`).
 */
export async function listSubaccounts(
  config: PaystackConfig,
): Promise<SubaccountState[]> {
  const all: SubaccountState[] = [];
  for (let page = 1; page <= MAX_SUBACCOUNT_PAGES; page += 1) {
    const query = new URLSearchParams({
      perPage: String(SUBACCOUNT_PAGE),
      page: String(page),
    });
    const batch = await call(
      config,
      `/subaccount?${query}`,
      z.array(subaccountState),
    );
    all.push(...batch);
    if (batch.length < SUBACCOUNT_PAGE) break;
  }
  return all;
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex))
    return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function hmac512(key: string, payload: string): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(payload)),
  );
}

export type SignatureCheck =
  { ok: true } | { ok: false; reason: "missing" | "mismatch" };

/**
 * Check a webhook really came from Paystack, over the RAW body (read it with
 * `request.text()` before any JSON parsing): `x-paystack-signature` is the
 * HMAC-SHA512 of the raw body keyed with the secret key, the one way
 * Paystack signs (its dashboard offers no separate webhook secret), compared
 * in constant time. A replayed event changes nothing: every event is checked
 * against Paystack's own record of the payment before anything is written.
 */
export async function verifySignature(
  rawBody: string,
  headers: Headers,
  secretKey: string,
): Promise<SignatureCheck> {
  const given = headers.get("x-paystack-signature");
  if (!given) return { ok: false, reason: "missing" };
  const bytes = fromHex(given);
  if (!bytes) return { ok: false, reason: "mismatch" };
  return sameBytes(await hmac512(secretKey, rawBody), bytes)
    ? { ok: true }
    : { ok: false, reason: "mismatch" };
}

const refundList = z.array(
  z.object({ status: z.string(), amount: z.number().optional() }).loose(),
);

/**
 * Whether Paystack itself has a processed refund for this payment. A
 * webhook's word alone never ends a pass (the pen test, 2026-11-28): the
 * transaction is looked up by our reference, then its refunds by
 * Paystack's id for it.
 */
export async function refundProcessed(
  config: PaystackConfig,
  reference: string,
): Promise<boolean> {
  const verified = await verifyTransaction(config, reference);
  if (verified.reference !== reference || verified.id === null) return false;
  const refunds = await call(
    config,
    `/refund?transaction=${encodeURIComponent(String(verified.id))}`,
    refundList,
  );
  return refunds.some((r) => r.status === "processed");
}

/**
 * Asks Paystack to refund a payment in full (DriveRush's own passes only:
 * a school pass is never refunded by DriveRush, owner 2026-11-28). The
 * money goes back over days; the pass ends when Paystack's
 * `refund.processed` webhook arrives and is confirmed (`refundProcessed`).
 */
export function createRefund(config: PaystackConfig, reference: string) {
  return call(
    config,
    "/refund",
    z.object({ status: z.string().optional() }).loose(),
    {
      method: "POST",
      body: {
        transaction: reference,
        merchant_note: "Refunded by DriveRush",
      },
    },
  );
}

const settlementList = z.array(
  z
    .object({
      id: z.union([z.number(), z.string()]),
      status: z.string(),
      total_amount: z.number().nullable().optional(),
      effective_amount: z.number().nullable().optional(),
      total_fees: z.number().nullable().optional(),
      settlement_date: z.string().nullable().optional(),
    })
    .loose(),
);

export type PaystackSettlement = {
  id: string;
  status: string;
  /** What reached the bank (KES). */
  amountKes: number;
  feesKes: number;
  settledOn: string;
  raw: Record<string, unknown>;
};

const SETTLEMENTS_PER_PAGE = 100;
const MAX_SETTLEMENT_PAGES = 20;

/**
 * Payouts Paystack made since `from`: DriveRush's own (`subaccount: "none"`)
 * or one school's, named by the subaccount's number (`id` of
 * `fetchSubaccount`), as Paystack's own dashboard does, not its `ACCT_`
 * code: asked by code, none of a school's payouts ever came back (owner,
 * 2026-12-15). Amounts are read as subunits like every other Paystack
 * amount; the first live payout is checked against the bank (see
 * docs/schools/payments.md, "Payouts").
 */
export async function listSettlements(
  config: PaystackConfig,
  { subaccount, from }: { subaccount: string; from: string },
): Promise<PaystackSettlement[]> {
  // A page at a time until a short one: a busy week can pass 100 payouts.
  const rows: z.infer<typeof settlementList> = [];
  for (let page = 1; page <= MAX_SETTLEMENT_PAGES; page += 1) {
    const query = new URLSearchParams({
      perPage: String(SETTLEMENTS_PER_PAGE),
      page: String(page),
      subaccount,
      from: `${from}T00:00:00.000Z`,
    });
    const batch = await call(config, `/settlement?${query}`, settlementList);
    rows.push(...batch);
    if (batch.length < SETTLEMENTS_PER_PAGE) break;
  }
  return rows.map((r) => ({
    id: String(r.id),
    status: r.status,
    amountKes: fromSubunits(r.effective_amount ?? r.total_amount ?? 0),
    feesKes: fromSubunits(r.total_fees ?? 0),
    settledOn: (r.settlement_date ?? new Date().toISOString()).slice(0, 10),
    raw: r,
  }));
}

/** How many rows one page of a list asks for (Paystack's lists page at 100). */
const LIST_PAGE = 100;

/**
 * The references of the payments a payout paid out (ours start dr_), a
 * page at a time until a short one: a busy payout holds more than one page.
 * DriveRush's payouts list them at `/settlement/:id/transactions`; a
 * school's (a subaccount's) do not, and are asked as Paystack's own
 * dashboard asks, `/transaction?subaccount_settlement=<id>`: asked the
 * first way, the Gonasi school's payout 12901328 came back with no sales
 * and the check said it paid nothing (owner, 2026-12-18).
 */
export async function settlementReferences(
  config: PaystackConfig,
  settlementId: string,
  { school }: { school: boolean },
): Promise<string[]> {
  const rows: { reference: string; status?: string }[] = [];
  for (let page = 1; page <= MAX_SETTLEMENT_PAGES; page += 1) {
    const query = new URLSearchParams({
      perPage: String(LIST_PAGE),
      page: String(page),
    });
    if (school) query.set("subaccount_settlement", settlementId);
    const path = school
      ? `/transaction?${query}`
      : `/settlement/${encodeURIComponent(settlementId)}/transactions?${query}`;
    const batch = await call(
      config,
      path,
      z.array(
        z
          .object({ reference: z.string(), status: z.string().optional() })
          .loose(),
      ),
    );
    rows.push(...batch);
    if (batch.length < LIST_PAGE) break;
  }
  return rows
    .filter((r) => r.status === undefined || r.status === "success")
    .map((r) => r.reference)
    .filter((r) => /^dr_/.test(r));
}

/** One of Paystack's payments, as the check against Paystack reads it. */
export type PaystackPayment = {
  reference: string;
  /** Paystack's word: success, failed, abandoned, reversed, ongoing... */
  status: string;
  amount_kes: number;
  fees_kes: number | null;
  currency: string;
  created_at: string;
};

const transactionList = z.array(
  z
    .object({
      reference: z.string().nullable().optional(),
      status: z.string(),
      amount: z.number(),
      fees: z.number().nullable().optional(),
      currency: z.string().nullable().optional(),
      created_at: z.string().nullable().optional(),
      createdAt: z.string().nullable().optional(),
    })
    .loose(),
);

/** A runaway guard: 5,000 payments in one window. */
const MAX_TRANSACTION_PAGES = 50;

/**
 * Every payment Paystack holds for the business created in [from, to),
 * any status, a page at a time until a short one. A list longer than the
 * guard is refused rather than answered in part: a payment left out would
 * look missing at Paystack.
 */
export async function listTransactions(
  config: PaystackConfig,
  { from, to }: { from: string; to: string },
): Promise<PaystackPayment[]> {
  const rows: z.infer<typeof transactionList> = [];
  for (let page = 1; ; page += 1) {
    if (page > MAX_TRANSACTION_PAGES)
      throw new Error(
        `more than ${MAX_TRANSACTION_PAGES * LIST_PAGE} payments to compare`,
      );
    const query = new URLSearchParams({
      perPage: String(LIST_PAGE),
      page: String(page),
      from,
      to,
    });
    const batch = await call(config, `/transaction?${query}`, transactionList);
    rows.push(...batch);
    if (batch.length < LIST_PAGE) break;
  }
  return rows.flatMap((r) => {
    const createdAt = r.created_at ?? r.createdAt;
    if (!r.reference || !createdAt) return [];
    return [
      {
        reference: r.reference,
        status: r.status.toLowerCase(),
        amount_kes: fromSubunits(r.amount),
        fees_kes:
          r.fees === null || r.fees === undefined ? null : fromSubunits(r.fees),
        currency: (r.currency ?? "KES").toUpperCase(),
        created_at: createdAt,
      },
    ];
  });
}

/**
 * The business's balance in shillings (GET /balance, KES; null when
 * Paystack lists none). Read as subunits like every other amount; Paystack
 * does not document what it holds, so the check shows it, never judges it.
 */
export async function fetchBalance(
  config: PaystackConfig,
): Promise<number | null> {
  const rows = await call(
    config,
    "/balance",
    z.array(z.object({ currency: z.string(), balance: z.number() }).loose()),
  );
  const kes = rows.find((r) => r.currency.toUpperCase() === "KES");
  return kes ? fromSubunits(kes.balance) : null;
}
