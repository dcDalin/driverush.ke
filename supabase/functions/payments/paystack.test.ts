import { assertEquals } from "@std/assert";

import {
  PAYSTACK_API,
  paystackBase,
  refundProcessed,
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
  const fetch = (input: RequestInfo | URL) => {
    asked.push(String(input));
    const body = bodies[Math.min(asked.length - 1, bodies.length - 1)];
    return Promise.resolve(new Response(JSON.stringify(body)));
  };
  return {
    asked,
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
