import { assertEquals } from "@std/assert";

import type { Json } from "../_shared/database.types.ts";
import type { Confirmed } from "../_shared/payments/confirm.ts";
import { PaystackError } from "../_shared/paystack/client.ts";
import {
  ourReference,
  paystackWebhook,
  refundReference,
  type WebhookDeps,
} from "./webhook.ts";

const KEY = "sk_test_webhook_tests";

async function signed(body: unknown, key = KEY) {
  const raw = JSON.stringify(body);
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(raw)),
  );
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { raw, headers: new Headers({ "x-paystack-signature": hex }) };
}

function fakes(over: Partial<WebhookDeps> = {}) {
  const confirmed: string[] = [];
  const refunded: Array<{ reference: string; raw: Json }> = [];
  const logged: string[] = [];
  const deps: WebhookDeps = {
    secretKey: KEY,
    confirm: (reference) => {
      confirmed.push(reference);
      return Promise.resolve({ outcome: "paid" });
    },
    refundProcessed: () => Promise.resolve(true),
    refund: (reference, raw) => {
      refunded.push({ reference, raw });
      return Promise.resolve(null);
    },
    log: (line) => logged.push(line),
    ...over,
  };
  return { deps, confirmed, refunded, logged };
}

const charge = (reference: unknown) => ({
  event: "charge.success",
  data: { reference, amount: 120000, status: "success" },
});

const confirmAs = (answer: Confirmed) => () => Promise.resolve(answer);

Deno.test("knows our references from anything else on the account", () => {
  assertEquals(ourReference("dr_0123abcd"), "dr_0123abcd");
  assertEquals(ourReference("T123456"), null);
  assertEquals(ourReference("dr_bad;drop"), null);
  assertEquals(ourReference(42), null);
});

Deno.test("finds a refund's transaction in either shape", () => {
  assertEquals(refundReference({ transaction_reference: "dr_a1" }), "dr_a1");
  assertEquals(
    refundReference({ transaction: { reference: "dr_b2" } }),
    "dr_b2",
  );
  assertEquals(refundReference({ transaction_reference: "T9" }), null);
  assertEquals(refundReference({ transaction: "dr_c3" }), null);
});

Deno.test(
  "refuses an unsigned or wrongly signed event, asking nothing",
  async () => {
    const { deps, confirmed } = fakes();
    const good = await signed(charge("dr_x1"));
    assertEquals(await paystackWebhook(good.raw, new Headers(), deps), 401);
    const wrong = await signed(charge("dr_x1"), "sk_test_someone_else");
    assertEquals(await paystackWebhook(wrong.raw, wrong.headers, deps), 401);
    // Signed, then changed on the way.
    const changed = good.raw.replace("dr_x1", "dr_x2");
    assertEquals(await paystackWebhook(changed, good.headers, deps), 401);
    assertEquals(confirmed, []);
  },
);

Deno.test("a signed body that is not an event is a 400", async () => {
  const { deps } = fakes();
  for (const body of [{ event: 1 }, { event: "charge.success" }, "text"]) {
    const s = await signed(body);
    assertEquals(await paystackWebhook(s.raw, s.headers, deps), 400);
  }
});

Deno.test(
  "charge.success asks Paystack again and settles ours only",
  async () => {
    const { deps, confirmed } = fakes();
    const ours = await signed(charge("dr_paid1"));
    assertEquals(await paystackWebhook(ours.raw, ours.headers, deps), 200);
    const theirs = await signed(charge("T_not_ours"));
    assertEquals(await paystackWebhook(theirs.raw, theirs.headers, deps), 200);
    assertEquals(confirmed, ["dr_paid1"]);
  },
);

Deno.test(
  "charge.success: Paystack unreachable is a 500, so it sends again",
  async () => {
    const { deps } = fakes({
      confirm: confirmAs({ outcome: "waiting", status: "unknown" }),
    });
    const s = await signed(charge("dr_down1"));
    assertEquals(await paystackWebhook(s.raw, s.headers, deps), 500);
  },
);

Deno.test(
  "charge.success: still pending at Paystack is answered 200",
  async () => {
    const { deps } = fakes({
      confirm: confirmAs({ outcome: "waiting", status: "ongoing" }),
    });
    const s = await signed(charge("dr_slow1"));
    assertEquals(await paystackWebhook(s.raw, s.headers, deps), 200);
  },
);

Deno.test(
  "charge.success: a refusal that will not change is 200 and logged",
  async () => {
    for (const message of [
      "amount_mismatch",
      "refunded",
      "no_payer",
      "no_branch",
    ]) {
      const { deps, logged } = fakes({
        confirm: confirmAs({ outcome: "problem", message }),
      });
      const s = await signed(charge("dr_bad1"));
      assertEquals(await paystackWebhook(s.raw, s.headers, deps), 200, message);
      assertEquals(logged.length, 1, message);
    }
    // Not in our books: nothing to log.
    const { deps, logged } = fakes({
      confirm: confirmAs({ outcome: "problem", message: "not_found" }),
    });
    const s = await signed(charge("dr_unknown1"));
    assertEquals(await paystackWebhook(s.raw, s.headers, deps), 200);
    assertEquals(logged, []);
  },
);

Deno.test(
  "charge.success: any other refusal is a 500 (tried again)",
  async () => {
    const { deps } = fakes({
      confirm: confirmAs({ outcome: "problem", message: "deadlock detected" }),
    });
    const s = await signed(charge("dr_busy1"));
    assertEquals(await paystackWebhook(s.raw, s.headers, deps), 500);
  },
);

const refundEvent = (reference: string) => ({
  event: "refund.processed",
  data: { transaction_reference: reference, status: "processed" },
});

Deno.test(
  "refund.processed stops the pass once Paystack confirms it",
  async () => {
    const { deps, refunded } = fakes();
    const s = await signed(refundEvent("dr_ref1"));
    assertEquals(await paystackWebhook(s.raw, s.headers, deps), 200);
    assertEquals(
      refunded.map((r) => r.reference),
      ["dr_ref1"],
    );
  },
);

Deno.test(
  "refund.processed: a refund Paystack does not know changes nothing",
  async () => {
    const { deps, refunded, logged } = fakes({
      refundProcessed: () => Promise.resolve(false),
    });
    const s = await signed(refundEvent("dr_ref2"));
    assertEquals(await paystackWebhook(s.raw, s.headers, deps), 200);
    assertEquals(refunded, []);
    assertEquals(logged.length, 1);
  },
);

Deno.test(
  "refund.processed: Paystack unreachable or our side failing is a 500",
  async () => {
    const down = fakes({
      refundProcessed: () => Promise.reject(new PaystackError("down", 502)),
    });
    const s = await signed(refundEvent("dr_ref3"));
    assertEquals(await paystackWebhook(s.raw, s.headers, down.deps), 500);
    assertEquals(down.refunded, []);

    const busy = fakes({ refund: () => Promise.resolve("deadlock detected") });
    assertEquals(await paystackWebhook(s.raw, s.headers, busy.deps), 500);
    const unknown = fakes({ refund: () => Promise.resolve("not_found") });
    assertEquals(await paystackWebhook(s.raw, s.headers, unknown.deps), 200);
  },
);

Deno.test("any other event is acknowledged and ignored", async () => {
  const { deps, confirmed, refunded } = fakes();
  const s = await signed({
    event: "transfer.success",
    data: { reference: "dr_t1" },
  });
  assertEquals(await paystackWebhook(s.raw, s.headers, deps), 200);
  assertEquals([confirmed, refunded], [[], []]);
});
