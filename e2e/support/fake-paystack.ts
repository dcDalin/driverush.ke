/**
 * A small stand-in for Paystack, for the end-to-end tests (owner,
 * 2026-11-28: payments in e2e run against a local fake). The app is pointed
 * at it with `PAYSTACK_API_BASE` (honoured only for a loopback address,
 * `app/lib/payments/paystack.server.ts`). It speaks the few endpoints the
 * app calls, with Paystack's envelope (`{ status, message, data }`) and
 * subunits (KES x 100):
 *
 *   POST /transaction/initialize      a checkout page here, at /checkout/:ref
 *   GET  /transaction/verify/:ref     how it ended
 *   GET  /bank                        Kenyan banks
 *   POST /subaccount, PUT /subaccount/:code
 *   POST /refund, GET /refund?transaction=<id>
 *   GET  /settlement, GET /settlement/:id/transactions
 *
 * The checkout page has Pay and Cancel. Pay marks the payment a success,
 * posts a signed `charge.success` webhook to the app (Paystack's
 * timestamped `Paystack-Signature` with the whsec_ secret, and the older
 * `x-paystack-signature` with the secret key), then sends the browser to the
 * callback URL, as Paystack does. A split that is not DriveRush's (a
 * subaccount, a flat charge below the total, `bearer: subaccount`) is
 * refused at initialize. A refund is processed
 * at once and its `refund.processed` webhook sent. `POST /__test/payout`
 * settles everything paid and not yet paid out: DriveRush's share to the
 * main account, each school's share (less the fee) to its subaccount.
 *
 * Run: `npx tsx e2e/support/fake-paystack.ts` (port FAKE_PAYSTACK_PORT,
 * 5738; the app's webhook at APP_WEBHOOK_URL).
 */
import { createHmac } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

const PORT = Number(process.env.FAKE_PAYSTACK_PORT ?? 5738);
const SECRET = process.env.PAYSTACK_SECRET_KEY ?? "sk_test_e2e_fake";
const WHSEC = process.env.PAYSTACK_WEBHOOK_SECRET ?? null;
const WEBHOOK =
  process.env.APP_WEBHOOK_URL ?? "http://localhost:5739/api/webhooks/paystack";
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
const subaccounts = new Map<
  string,
  { code: string; active: boolean; business_name: string }
>();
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
  // Both of Paystack's schemes, as it sends them: the timestamped one
  // (whsec_ secret) and the older one (the secret key).
  const t = Math.floor(Date.now() / 1000);
  const timestamped = WHSEC
    ? `t=${t},v1=whk_fake:${createHmac("sha512", WHSEC).update(`${t}.${body}`).digest("hex")}`
    : null;
  try {
    await fetch(WEBHOOK, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-paystack-signature": signature,
        ...(timestamped ? { "Paystack-Signature": timestamped } : {}),
      },
      body,
    });
  } catch (error) {
    console.error("[fake-paystack] webhook failed:", error);
  }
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
  if (path === "/__test/state") {
    return send(res, 200, {
      transactions: [...transactions.values()],
      settlements,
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
    return ok(res, [
      { name: "Equity Bank", code: "68", type: "kepss", active: true },
      { name: "KCB Bank", code: "01", type: "kepss", active: true },
    ]);
  }
  if (path === "/subaccount" && method === "POST") {
    const b = await bodyOf(req);
    const code = `ACCT_e2e${nextId++}`;
    const sub = {
      code,
      active: true,
      business_name: String(b.business_name ?? "School"),
    };
    subaccounts.set(code, sub);
    return ok(
      res,
      {
        subaccount_code: code,
        business_name: sub.business_name,
        account_number: String(b.account_number ?? ""),
        settlement_bank: String(b.settlement_bank ?? ""),
      },
      "Subaccount created",
    );
  }
  const sub = path.match(/^\/subaccount\/(.+)$/);
  if (sub && method === "PUT") {
    const found = subaccounts.get(decodeURIComponent(sub[1]!));
    if (found) found.active = false;
    return ok(res, found ?? {}, "Subaccount updated");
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
    const subaccount = url.searchParams.get("subaccount") ?? "none";
    return ok(
      res,
      settlements
        .filter((s) => s.subaccount === subaccount)
        .map(({ references: _refs, subaccount: _sub, ...s }) => s),
    );
  }
  const st = path.match(/^\/settlement\/(\d+)\/transactions$/);
  if (st && method === "GET") {
    const s = settlements.find((x) => x.id === Number(st[1]));
    return ok(
      res,
      (s?.references ?? []).map((reference) => ({ reference })),
    );
  }
  return bad(res, 404, `The fake has no ${method} ${path}`);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[fake-paystack] listening on http://127.0.0.1:${PORT}`);
});
