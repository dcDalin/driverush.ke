/**
 * A small stand-in for Paystack, for the end-to-end tests (owner,
 * 2026-11-28: payments in e2e run against a local fake). The app is pointed
 * at it with `PAYSTACK_API_BASE` (honoured only for a loopback address,
 * `paystackBase` in `supabase/functions/_shared/paystack/client.ts`). It
 * speaks the few endpoints the `payments` function calls, with Paystack's
 * envelope (`{ status, message, data }`) and subunits (KES x 100):
 *
 *   POST /transaction/initialize      a checkout page here, at /checkout/:ref
 *   GET  /transaction/verify/:ref     how it ended
 *   GET  /bank                        Kenyan banks and mobile money, `?type=`
 *   POST /subaccount                  refuses a bank not on the list
 *   GET  /subaccount?perPage=&page=   the list, a page at a time (active
 *                                     as 1 or 0, no is_verified: as Paystack)
 *   GET  /subaccount/:code            unverified, no account name (Kenya),
 *                                     with its number (`id`)
 *   PUT  /subaccount/:code            its details, split (percentage_charge)
 *                                     and on or off; never its bank
 *   POST /refund, GET /refund?transaction=<id>
 *   GET  /settlement, GET /settlement/:id/transactions (`subaccount=` is
 *                                     `none` or a subaccount's number, as
 *                                     Paystack's; its code lists nothing;
 *                                     paged by `perPage` and `page`; a
 *                                     subaccount's payout lists no sales)
 *   GET  /transaction                 every payment created in `from` to
 *                                     `to`, paged (the check against
 *                                     Paystack); with
 *                                     `subaccount_settlement=<id>`, a
 *                                     subaccount's payout's sales
 *   GET  /balance                     DriveRush's part of what is paid and
 *                                     not yet paid out, in KES
 *
 * The checkout page has Pay and Cancel. Pay marks the payment a success,
 * posts a `charge.success` webhook to the local Supabase's `payments`
 * function (as Paystack posts to the hosted one), signed as Paystack signs
 * (`x-paystack-signature`, with the secret key), then sends the browser to the
 * callback URL, as Paystack does. A split that is not DriveRush's (a
 * subaccount, a flat charge below the total, `bearer: subaccount`) is
 * refused at initialize. A refund is processed
 * at once and its `refund.processed` webhook sent. `POST /__test/payout`
 * settles everything paid and not yet paid out: DriveRush's share to the
 * main account, each school's share (less the fee) to its subaccount.
 * `POST /__test/verify/:code` marks a subaccount verified, as pressing
 * Verify on Paystack's dashboard does; `/__test/state` lists subaccounts
 * with what was sent for each (contact, metadata).
 *
 * Run: `npx tsx e2e/support/fake-paystack.ts` (port FAKE_PAYSTACK_PORT,
 * 5751; the webhook at APP_WEBHOOK_URL). One runs on this computer, for
 * `npm run dev` and the e2e alike, because the local function asks it too.
 */
import { createHmac } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

const PORT = Number(process.env.FAKE_PAYSTACK_PORT ?? 5751);
const SECRET = process.env.PAYSTACK_SECRET_KEY ?? "sk_test_local_dev";
const WEBHOOK =
  process.env.APP_WEBHOOK_URL ??
  "http://127.0.0.1:54721/functions/v1/payments/webhook";
const FEE_RATE = 0.015;

type Transaction = {
  id: number;
  reference: string;
  amount: number;
  email: string;
  callback: string;
  subaccount: string | null;
  charge: number;
  fees: number;
  status: "ongoing" | "success" | "abandoned";
  paidAt: string | null;
  createdAt: string;
  settled: boolean;
  refunded: boolean;
};
type Settlement = {
  id: number;
  subaccount: string;
  total_amount: number;
  effective_amount: number;
  total_fees: number;
  status: "success";
  settlement_date: string;
  references: string[];
};

const transactions = new Map<string, Transaction>();
type Subaccount = {
  /** Paystack's number for it, which payouts are filtered by. */
  id: number;
  code: string;
  active: boolean;
  verified: boolean;
  business_name: string;
  settlement_bank: string;
  account_number: string;
  /** DriveRush's percentage (the school's deal). */
  percentage_charge: number;
  description: string | null;
  primary_contact_email: string | null;
  primary_contact_name: string | null;
  primary_contact_phone: string | null;
  /** As Paystack keeps it: the string that was sent. */
  metadata: unknown;
  sent: Record<string, unknown>;
};

/** A subaccount as Paystack answers it (fetch and update). */
function subaccountView(found: Subaccount) {
  return {
    id: found.id,
    subaccount_code: found.code,
    business_name: found.business_name,
    description: found.description,
    settlement_bank: found.settlement_bank,
    account_number: found.account_number,
    // Kenya cannot resolve an account: Paystack has no name to give.
    account_name: null,
    is_verified: found.verified,
    active: found.active,
    percentage_charge: found.percentage_charge,
    primary_contact_email: found.primary_contact_email,
    primary_contact_name: found.primary_contact_name,
    primary_contact_phone: found.primary_contact_phone,
    metadata: found.metadata,
  };
}

const textOr = (value: unknown, fallback: string | null) =>
  typeof value === "string" ? value : fallback;
const subaccounts = new Map<string, Subaccount>();

/**
 * The local demo's two schools hold subaccounts the seed wrote, not made
 * here (`supabase/seeds/local_demo.sql`: Heltz on Equity, Top Gear on KCB).
 * Paystack holds every subaccount DriveRush records, so this one starts
 * with them: the hourly check asks for their payouts by number.
 */
for (const [id, code, name, bank, number, percent] of [
  [
    3_900_001,
    "ACCT_local_heltz",
    "Heltz Driving Academy",
    "Equity Bank",
    "0123454321",
    25,
  ],
  [
    3_900_002,
    "ACCT_local_topgear",
    "Top Gear Driving School",
    "KCB Bank",
    "0123451188",
    20,
  ],
] as const) {
  subaccounts.set(code, {
    id,
    code,
    active: true,
    verified: true,
    business_name: name,
    settlement_bank: bank,
    account_number: number,
    percentage_charge: percent,
    description: null,
    primary_contact_email: null,
    primary_contact_name: null,
    primary_contact_phone: null,
    metadata: null,
    sent: {},
  });
}

/** Paystack's Kenyan list in miniature: three banks (one spelt as Paystack does, "I & M") and M-PESA. */
const BANKS = [
  {
    name: "Equity Bank",
    slug: "equity-bank",
    code: "68",
    longcode: "",
    type: "kepss",
  },
  {
    name: "KCB Bank",
    slug: "kcb-bank",
    code: "01",
    longcode: "",
    type: "kepss",
  },
  {
    name: "I & M Bank Kenya Ltd",
    slug: "i-m-bank-kenya",
    code: "57",
    longcode: "",
    type: "kepss",
  },
  {
    name: "M-PESA",
    slug: "mpesa",
    code: "MPESA",
    longcode: "",
    type: "mobile_money",
  },
].map((b) => ({
  ...b,
  active: true,
  is_deleted: false,
  country: "Kenya",
  currency: "KES",
}));
const settlements: Settlement[] = [];
let nextId = 4_000_000;

const send = (
  res: ServerResponse,
  status: number,
  body: unknown,
  type = "application/json",
) => {
  res.writeHead(status, { "Content-Type": type });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const ok = (res: ServerResponse, data: unknown, message = "OK") =>
  send(res, 200, { status: true, message, data });
const bad = (res: ServerResponse, status: number, message: string) =>
  send(res, status, { status: false, message });

async function bodyOf(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  if ((req.headers["content-type"] ?? "").includes("json"))
    return JSON.parse(text);
  return Object.fromEntries(new URLSearchParams(text));
}

async function webhook(event: string, data: Record<string, unknown>) {
  const body = JSON.stringify({ event, data });
  const signature = createHmac("sha512", SECRET).update(body).digest("hex");
  try {
    await fetch(WEBHOOK, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-paystack-signature": signature,
      },
      body,
    });
  } catch (error) {
    console.error("[fake-paystack] webhook failed:", error);
  }
}

/** One page of a list, as Paystack pages (`perPage`, `page` from 1). */
function paged<T>(url: URL, list: T[]): T[] {
  const perPage = Number(url.searchParams.get("perPage")) || 50;
  const page = Number(url.searchParams.get("page")) || 1;
  return list.slice((page - 1) * perPage, page * perPage);
}

const verifyData = (t: Transaction) => ({
  id: t.id,
  reference: t.reference,
  status: t.refunded ? "reversed" : t.status,
  amount: t.amount,
  currency: "KES",
  fees: t.status === "success" ? t.fees : null,
  paid_at: t.paidAt,
  channel: "mobile_money",
  customer: { email: t.email },
});

function checkoutPage(t: Transaction) {
  const kes = (t.amount / 100).toLocaleString("en-KE");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Fake Paystack checkout</title>
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:sans-serif;max-width:420px;margin:40px auto;padding:0 16px">
<h1>Fake Paystack</h1><p>Pay KES ${kes} as ${t.email}</p>
<form method="post" action="/checkout/${t.reference}/pay"><button type="submit">Pay KES ${kes}</button></form>
<form method="post" action="/checkout/${t.reference}/cancel" style="margin-top:12px"><button type="submit">Cancel</button></form>
</body></html>`;
}

function redirectTo(res: ServerResponse, t: Transaction) {
  const url = new URL(t.callback);
  url.searchParams.set("reference", t.reference);
  url.searchParams.set("trxref", t.reference);
  res.writeHead(303, { Location: url.toString() });
  res.end();
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  const method = req.method ?? "GET";
  const api = !path.startsWith("/checkout/") && !path.startsWith("/__test/");
  if (api && req.headers.authorization !== `Bearer ${SECRET}`) {
    return bad(res, 401, "Invalid key");
  }

  // ── The checkout page and its buttons (the learner's browser) ─────────
  const checkout = path.match(/^\/checkout\/([^/]+)(?:\/(pay|cancel))?$/);
  if (checkout) {
    const t = transactions.get(decodeURIComponent(checkout[1]!));
    if (!t) return send(res, 404, "No such checkout", "text/plain");
    if (!checkout[2])
      return send(res, 200, checkoutPage(t), "text/html; charset=utf-8");
    if (checkout[2] === "cancel") {
      t.status = "abandoned";
      return redirectTo(res, t);
    }
    t.status = "success";
    t.paidAt = new Date().toISOString();
    await webhook("charge.success", {
      reference: t.reference,
      amount: t.amount,
      status: "success",
    });
    return redirectTo(res, t);
  }

  if (path === "/__test/payout" && method === "POST") {
    const due = [...transactions.values()].filter(
      (t) => t.status === "success" && !t.settled && !t.refunded,
    );
    const groups = new Map<string, Transaction[]>();
    for (const t of due) {
      groups.set("none", [...(groups.get("none") ?? []), t]);
      if (t.subaccount)
        groups.set(t.subaccount, [...(groups.get(t.subaccount) ?? []), t]);
      t.settled = true;
    }
    const today = new Date().toISOString().slice(0, 10);
    for (const [subaccount, list] of groups) {
      const main = subaccount === "none";
      const effective = list.reduce(
        (sum, t) =>
          sum +
          (main
            ? t.subaccount
              ? t.charge
              : t.amount - t.fees
            : t.amount - t.charge - t.fees),
        0,
      );
      const fees = list.reduce(
        (sum, t) => sum + (main === !t.subaccount ? t.fees : 0),
        0,
      );
      if (effective <= 0) continue;
      settlements.push({
        id: nextId++,
        subaccount,
        total_amount: effective + fees,
        effective_amount: effective,
        total_fees: fees,
        status: "success",
        settlement_date: `${today}T10:00:00.000Z`,
        references: list.map((t) => t.reference),
      });
    }
    return send(res, 200, { settlements: settlements.length });
  }
  const verifying = path.match(/^\/__test\/verify\/(.+)$/);
  if (verifying && method === "POST") {
    const found = subaccounts.get(decodeURIComponent(verifying[1]!));
    if (!found) return send(res, 404, { error: "no such subaccount" });
    found.verified = true;
    return send(res, 200, { verified: found.code });
  }
  if (path === "/__test/state") {
    return send(res, 200, {
      transactions: [...transactions.values()],
      settlements,
      subaccounts: [...subaccounts.values()],
    });
  }

  // ── The API the app calls ─────────────────────────────────────────────
  if (path === "/transaction/initialize" && method === "POST") {
    const b = await bodyOf(req);
    const reference = String(b.reference ?? "");
    if (!reference) return bad(res, 400, "Reference required");
    if (transactions.has(reference))
      return bad(res, 400, "Duplicate Transaction Reference");
    const amount = Number(b.amount);
    // A split is the school's subaccount, DriveRush's flat charge, and the
    // subaccount paying Paystack's fee: anything else is refused, so a
    // wrong split never passes the e2e run.
    if (b.subaccount !== undefined) {
      const charge = Number(b.transaction_charge);
      if (!/^ACCT_/.test(String(b.subaccount)))
        return bad(res, 400, "Invalid subaccount code");
      if (!Number.isInteger(charge) || charge <= 0 || charge >= amount)
        return bad(
          res,
          400,
          "transaction_charge must be a positive amount below the total",
        );
      if (b.bearer !== "subaccount")
        return bad(res, 400, "DriveRush's split expects bearer: subaccount");
    }
    const t: Transaction = {
      id: nextId++,
      reference,
      amount,
      email: String(b.email ?? ""),
      callback: String(b.callback_url ?? ""),
      subaccount: b.subaccount ? String(b.subaccount) : null,
      charge: Number(b.transaction_charge ?? 0),
      fees: Math.round(amount * FEE_RATE),
      status: "ongoing",
      paidAt: null,
      createdAt: new Date().toISOString(),
      settled: false,
      refunded: false,
    };
    transactions.set(reference, t);
    return ok(
      res,
      {
        authorization_url: `http://127.0.0.1:${PORT}/checkout/${encodeURIComponent(reference)}`,
        access_code: `ac_${t.id}`,
        reference,
      },
      "Authorization URL created",
    );
  }
  const verify = path.match(/^\/transaction\/verify\/(.+)$/);
  if (verify && method === "GET") {
    const t = transactions.get(decodeURIComponent(verify[1]!));
    return t
      ? ok(res, verifyData(t), "Verification successful")
      : bad(res, 400, "Transaction reference not found");
  }
  if (path === "/bank" && method === "GET") {
    const type = url.searchParams.get("type");
    return ok(res, type ? BANKS.filter((b) => b.type === type) : BANKS);
  }
  if (path === "/subaccount" && method === "POST") {
    const b = await bodyOf(req);
    const bank = BANKS.find((x) => x.code === String(b.settlement_bank ?? ""));
    if (!bank) return bad(res, 400, "Invalid bank code");
    const id = nextId++;
    const code = `ACCT_e2e${id}`;
    const sub: Subaccount = {
      id,
      code,
      active: true,
      verified: false,
      business_name: String(b.business_name ?? "School"),
      settlement_bank: bank.name,
      account_number: String(b.account_number ?? ""),
      percentage_charge: Number(b.percentage_charge ?? 0),
      description: textOr(b.description, null),
      primary_contact_email: textOr(b.primary_contact_email, null),
      primary_contact_name: textOr(b.primary_contact_name, null),
      primary_contact_phone: textOr(b.primary_contact_phone, null),
      metadata: b.metadata ?? null,
      sent: b,
    };
    subaccounts.set(code, sub);
    return ok(res, subaccountView(sub), "Subaccount created");
  }
  if (path === "/subaccount" && method === "GET") {
    const perPage = Math.max(1, Number(url.searchParams.get("perPage") ?? 50));
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const all = [...subaccounts.values()].reverse();
    return ok(
      res,
      all.slice((page - 1) * perPage, page * perPage).map((found) => {
        const { is_verified: _verified, ...listed } = subaccountView(found);
        return { ...listed, active: found.active ? 1 : 0 };
      }),
      "Subaccounts retrieved",
    );
  }
  const sub = path.match(/^\/subaccount\/(.+)$/);
  if (sub && method === "GET") {
    const found = subaccounts.get(decodeURIComponent(sub[1]!));
    if (!found) return bad(res, 404, "Subaccount not found");
    return ok(res, subaccountView(found), "Subaccount retrieved");
  }
  if (sub && method === "PUT") {
    const found = subaccounts.get(decodeURIComponent(sub[1]!));
    const b = await bodyOf(req);
    if (!found) return bad(res, 404, "Subaccount not found");
    if (typeof b.percentage_charge === "number") {
      found.percentage_charge = b.percentage_charge;
    }
    if (typeof b.active === "boolean") found.active = b.active;
    found.business_name = textOr(b.business_name, found.business_name)!;
    found.description = textOr(b.description, found.description);
    found.primary_contact_email = textOr(
      b.primary_contact_email,
      found.primary_contact_email,
    );
    found.primary_contact_name = textOr(
      b.primary_contact_name,
      found.primary_contact_name,
    );
    found.primary_contact_phone = textOr(
      b.primary_contact_phone,
      found.primary_contact_phone,
    );
    if (b.metadata !== undefined) found.metadata = b.metadata;
    return ok(res, subaccountView(found), "Subaccount updated");
  }
  if (path === "/refund" && method === "POST") {
    const b = await bodyOf(req);
    const t = transactions.get(String(b.transaction ?? ""));
    if (!t || t.status !== "success")
      return bad(res, 400, "Transaction not found or not successful");
    t.refunded = true;
    await webhook("refund.processed", {
      status: "processed",
      transaction_reference: t.reference,
      amount: String(t.amount),
      currency: "KES",
    });
    return ok(
      res,
      {
        status: "processed",
        transaction: { id: t.id, reference: t.reference },
      },
      "Refund has been queued for processing",
    );
  }
  if (path === "/refund" && method === "GET") {
    const id = Number(url.searchParams.get("transaction"));
    const t = [...transactions.values()].find((x) => x.id === id);
    return ok(
      res,
      t?.refunded
        ? [{ id: 1, status: "processed", transaction: t.id, amount: t.amount }]
        : [],
    );
  }
  if (path === "/settlement" && method === "GET") {
    const filter = url.searchParams.get("subaccount") ?? "none";
    const subaccount =
      filter === "none"
        ? "none"
        : ([...subaccounts.values()].find((x) => String(x.id) === filter)
            ?.code ?? "");
    return ok(
      res,
      settlements
        .filter((s) => s.subaccount === subaccount)
        .map(({ references: _refs, subaccount: _sub, ...s }) => s),
    );
  }
  const st = path.match(/^\/settlement\/(\d+)\/transactions$/);
  if (st && method === "GET") {
    // As Paystack's: a subaccount's payout lists nothing here.
    const s = settlements.find(
      (x) => x.id === Number(st[1]) && x.subaccount === "none",
    );
    return ok(
      res,
      paged(url, s?.references ?? []).map((reference) => ({ reference })),
    );
  }
  const subSettlement = url.searchParams.get("subaccount_settlement");
  if (path === "/transaction" && method === "GET" && subSettlement) {
    const s = settlements.find(
      (x) => x.id === Number(subSettlement) && x.subaccount !== "none",
    );
    return ok(
      res,
      paged(url, s?.references ?? []).map((reference) => ({
        reference,
        status: "success",
      })),
    );
  }
  if (path === "/transaction" && method === "GET") {
    const from = Date.parse(url.searchParams.get("from") ?? "") || 0;
    const to = Date.parse(url.searchParams.get("to") ?? "") || Infinity;
    const list = [...transactions.values()].filter((t) => {
      const at = Date.parse(t.createdAt);
      return at >= from && at <= to;
    });
    return ok(
      res,
      paged(url, list).map((t) => ({
        ...verifyData(t),
        created_at: t.createdAt,
      })),
    );
  }
  if (path === "/balance" && method === "GET") {
    const held = [...transactions.values()]
      .filter((t) => t.status === "success" && !t.settled && !t.refunded)
      .reduce(
        (sum, t) => sum + (t.subaccount ? t.charge : t.amount - t.fees),
        0,
      );
    return ok(res, [{ currency: "KES", balance: held }]);
  }
  return bad(res, 404, `The fake has no ${method} ${path}`);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[fake-paystack] listening on http://127.0.0.1:${PORT}`);
});
