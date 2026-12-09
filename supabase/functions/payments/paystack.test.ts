import { assertEquals } from "@std/assert";

import {
  PAYSTACK_API,
  paystackBase,
  verifySignature,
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
