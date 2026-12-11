import { assertEquals } from "@std/assert";

import {
  createSubaccount,
  fetchSubaccount,
  listKenyanBanks,
  PAYSTACK_API,
  paystackBase,
  refundProcessed,
  listSubaccounts,
  metadataFor,
  schoolIdOf,
  updateSubaccount,
  verifySignature,
  verifyTransaction,
} from "../_shared/paystack/client.ts";

const SECRET = "sk_test_abc123";
const BODY = '{"event":"charge.success","data":{"reference":"dr_1"}}';

async function sign(key: string, payload: string) {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(payload)),
  );
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.test(
  "Paystack's signature: the raw body keyed with the secret key",
  async () => {
    const good = new Headers({
      "x-paystack-signature": await sign(SECRET, BODY),
    });
    assertEquals(await verifySignature(BODY, good, SECRET), { ok: true });
    assertEquals(await verifySignature(`${BODY} `, good, SECRET), {
      ok: false,
      reason: "mismatch",
    });
    assertEquals(await verifySignature(BODY, new Headers(), SECRET), {
      ok: false,
      reason: "missing",
    });
    const other = new Headers({
      "x-paystack-signature": await sign("sk_test_other", BODY),
    });
    assertEquals((await verifySignature(BODY, other, SECRET)).ok, false);
    const junk = new Headers({ "x-paystack-signature": "zz" });
    assertEquals((await verifySignature(BODY, junk, SECRET)).ok, false);
  },
);

Deno.test("a stand-in Paystack only on this computer", () => {
  assertEquals(paystackBase(undefined), PAYSTACK_API);
  assertEquals(
    paystackBase("http://127.0.0.1:5751/x"),
    "http://127.0.0.1:5751",
  );
  assertEquals(
    paystackBase("http://host.docker.internal:5751"),
    "http://host.docker.internal:5751",
  );
  assertEquals(paystackBase("https://127.0.0.1:5751"), PAYSTACK_API);
  assertEquals(paystackBase("http://evil.example"), PAYSTACK_API);
  assertEquals(paystackBase("not a url"), PAYSTACK_API);
});

function answering(...bodies: unknown[]) {
  const asked: string[] = [];
  const sent: unknown[] = [];
  const fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    asked.push(String(input));
    if (typeof init?.body === "string") sent.push(JSON.parse(init.body));
    const body = bodies[Math.min(asked.length - 1, bodies.length - 1)];
    return Promise.resolve(new Response(JSON.stringify(body)));
  };
  return {
    asked,
    sent,
    config: { secretKey: SECRET, base: "http://127.0.0.1:1", fetch },
  };
}

const verified = (status: string, extra: Record<string, unknown> = {}) => ({
  status: true,
  message: "Verification successful",
  data: {
    id: 42,
    reference: "dr_1",
    status,
    amount: 70000,
    currency: "KES",
    fees: 1050,
    channel: "mobile_money",
    ...extra,
  },
});

Deno.test("verify: a successful KES payment, in shillings", async () => {
  const { asked, config } = answering(verified("success"));
  const v = await verifyTransaction(config, "dr_1");
  assertEquals(
    [v.succeeded, v.amountKes, v.feeKes, v.channel],
    [true, 700, 10.5, "mobile_money"],
  );
  assertEquals(asked, ["http://127.0.0.1:1/transaction/verify/dr_1"]);
});

Deno.test("verify: an abandoned payment is not paid", async () => {
  const { config } = answering(verified("abandoned"));
  assertEquals((await verifyTransaction(config, "dr_1")).succeeded, false);
});

Deno.test(
  "refund: only a refund Paystack lists as processed counts",
  async () => {
    const done = answering(verified("reversed"), {
      status: true,
      message: "Refunds retrieved",
      data: [{ status: "processed" }],
    });
    assertEquals(await refundProcessed(done.config, "dr_1"), true);
    assertEquals(done.asked[1], "http://127.0.0.1:1/refund?transaction=42");

    const pending = answering(verified("reversed"), {
      status: true,
      message: "Refunds retrieved",
      data: [{ status: "pending" }],
    });
    assertEquals(await refundProcessed(pending.config, "dr_1"), false);

    // Paystack's answer is about another payment: not ours to stop.
    const other = answering(verified("reversed", { reference: "dr_2" }));
    assertEquals(await refundProcessed(other.config, "dr_1"), false);
  },
);

Deno.test(
  "banks: Kenya's active banks by name, mobile money left out",
  async () => {
    const { asked, config } = answering({
      status: true,
      message: "Banks retrieved",
      data: [
        { name: "KCB Bank", code: "01", type: "kepss", active: true },
        { name: "M-PESA", code: "MPESA", type: "mobile_money", active: true },
        { name: "Old Bank", code: "99", type: "kepss", active: false },
        { name: "Equity Bank", code: "68", type: "kepss" },
      ],
    });
    assertEquals(await listKenyanBanks(config), [
      { name: "Equity Bank", code: "68" },
      { name: "KCB Bank", code: "01" },
    ]);
    assertEquals(asked, ["http://127.0.0.1:1/bank?country=kenya&currency=KES"]);
  },
);

const HELTZ = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
const details = {
  businessName: "Heltz Driving School",
  description: "DriveRush school pass payouts",
  contactEmail: "owner@heltz.test",
  contactName: null,
  contactPhone: "+254700000000",
  percent: 35,
  active: true,
  metadata: {
    schoolId: HELTZ,
    school: "Heltz Driving School",
    schoolCode: "HELTZ",
    role: "pending",
  },
};

Deno.test(
  "subaccount: the school's name, its contact, the deal and our ids go to Paystack",
  async () => {
    const { sent, config } = answering({
      status: true,
      message: "Subaccount created",
      data: {
        subaccount_code: "ACCT_x",
        business_name: "Heltz Driving School",
        account_number: "0123456789",
        settlement_bank: "Equity Bank Kenya Ltd",
      },
    });
    await createSubaccount(config, {
      bankCode: "68",
      accountNumber: "0123456789",
      details,
    });
    assertEquals(sent, [
      {
        business_name: "Heltz Driving School",
        description: "DriveRush school pass payouts",
        percentage_charge: 35,
        primary_contact_email: "owner@heltz.test",
        primary_contact_phone: "+254700000000",
        metadata: metadataFor(details.metadata),
        settlement_bank: "68",
        account_number: "0123456789",
      },
    ]);
  },
);

Deno.test(
  "subaccount: metadata Paystack's dashboard shows, and our id back",
  () => {
    const meta = metadataFor(details.metadata);
    const parsed = JSON.parse(meta) as {
      school_id: string;
      custom_fields: { variable_name: string; value: string }[];
    };
    assertEquals(parsed.school_id, HELTZ);
    assertEquals(
      parsed.custom_fields.map((f) => f.variable_name),
      ["school", "school_id", "school_code", "driverush_role"],
    );
    assertEquals(schoolIdOf(meta), HELTZ);
    assertEquals(schoolIdOf(JSON.parse(meta)), HELTZ);
    // Only our id in custom_fields (someone edited the top on the dashboard).
    assertEquals(
      schoolIdOf({
        custom_fields: [{ variable_name: "school_id", value: HELTZ }],
      }),
      HELTZ,
    );
    // Not ours: never touched.
    assertEquals(schoolIdOf(null), null);
    assertEquals(schoolIdOf("not json"), null);
    assertEquals(schoolIdOf({ school_id: "s1" }), null);
    assertEquals(schoolIdOf({ shop: "Gonasi" }), null);
  },
);

Deno.test(
  "subaccount: an update sends everything, never the bank",
  async () => {
    const { sent, asked, config } = answering({
      status: true,
      message: "Subaccount updated",
      data: { subaccount_code: "ACCT_x", percentage_charge: 35, active: false },
    });
    const state = await updateSubaccount(config, "ACCT_x", {
      ...details,
      active: false,
    });
    assertEquals(asked, ["http://127.0.0.1:1/subaccount/ACCT_x"]);
    assertEquals(sent, [
      {
        business_name: "Heltz Driving School",
        description: "DriveRush school pass payouts",
        percentage_charge: 35,
        primary_contact_email: "owner@heltz.test",
        primary_contact_phone: "+254700000000",
        metadata: metadataFor(details.metadata),
        active: false,
      },
    ]);
    assertEquals([state.percentage_charge, state.active], [35, false]);
  },
);

Deno.test(
  "subaccount: the list, a page at a time, active as 1 or 0",
  async () => {
    const page = (n: number, from: number) =>
      Array.from({ length: n }, (_, i) => ({
        subaccount_code: `ACCT_${from + i}`,
        active: 1,
        percentage_charge: 40,
      }));
    const { asked, config } = answering(
      { status: true, message: "ok", data: page(100, 0) },
      {
        status: true,
        message: "ok",
        data: [{ ...page(1, 100)[0], active: 0 }],
      },
    );
    const all = await listSubaccounts(config);
    assertEquals(all.length, 101);
    assertEquals([all[0]?.active, all[100]?.active], [true, false]);
    assertEquals(asked, [
      "http://127.0.0.1:1/subaccount?perPage=100&page=1",
      "http://127.0.0.1:1/subaccount?perPage=100&page=2",
    ]);
  },
);

Deno.test("subaccount: what Paystack holds, verified or not", async () => {
  const { asked, config } = answering({
    status: true,
    message: "Subaccount retrieved",
    data: {
      subaccount_code: "ACCT_x",
      business_name: "Heltz Driving School",
      settlement_bank: "Equity Bank Kenya Ltd",
      account_number: "0123456789",
      account_name: null,
      is_verified: false,
      active: true,
    },
  });
  const state = await fetchSubaccount(config, "ACCT_x");
  assertEquals([state.is_verified, state.account_name], [false, null]);
  assertEquals(asked, ["http://127.0.0.1:1/subaccount/ACCT_x"]);
});
