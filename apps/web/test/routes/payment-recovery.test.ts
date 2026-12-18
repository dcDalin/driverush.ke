/**
 * When a payment's news goes wrong: Paystack down when the webhook asks it
 * (500, so Paystack sends the event again), a reference that is not in our
 * books, an amount that does not match, the webhook and the return page
 * both settling. (The reconcile job that settles a payment whose webhook
 * never came is the Edge Function `payments`: its Deno tests and
 * supabase/tests/database/payment_jobs.test.sql.) Paystack and Mailpit are
 * stubbed; fresh accounts only.
 */
import { createHmac } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { action as passAction } from "~/routes/pass";
import { loader as doneLoader } from "~/routes/pass-done";

import { serviceClient } from "../db/helpers";
import { makeAccount, rawPost, SECRET, stubNetwork } from "../security/support";
import { postPaystackWebhook } from "../support/payments-function";
import { TEST_PAYSTACK } from "../support/test-env";
import {
  doneOf,
  getRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

let net: ReturnType<typeof stubNetwork>;
/** Paystack answers 502 to every verify while this is on. */
let paystackDown = false;

beforeAll(() => {
  net = stubNetwork();
  const stubbed = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (
        paystackDown &&
        url.startsWith(`${TEST_PAYSTACK}/transaction/verify/`)
      ) {
        return new Response("Bad gateway", { status: 502 });
      }
      return stubbed(input, init);
    },
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const legacySigned = (body: string) =>
  new Request("http://localhost/api/webhooks/paystack", {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      "x-paystack-signature": createHmac("sha512", SECRET)
        .update(body)
        .digest("hex"),
    },
  });

const charged = (reference: string) =>
  JSON.stringify({ event: "charge.success", data: { reference } });

/** Paystack's webhook, posted to the Edge Function `payments` (/webhook). */
const webhook = async ({ request }: { request: Request }) =>
  postPaystackWebhook(
    await request.text(),
    request.headers.get("x-paystack-signature"),
    { secretKey: SECRET, base: TEST_PAYSTACK },
  );

const hook = (request: Request) =>
  run(() => webhook(routeArgs({ request }) as never));

/** A fresh learner starts a KES 1,200 pass of their own; its reference. */
async function startCheckout(label: string) {
  const learner = await makeAccount(label);
  const cookie = await signInCookies(learner.email);
  const out = await run(() =>
    passAction(
      routeArgs({
        request: rawPost(
          "/pass",
          Object.entries(
            remixFields({ intent: "buy", plan: "learner_pass", level: "" }),
          ),
          cookie,
        ),
      }) as never,
    ),
  );
  const reference = (out.headers.get("location") ?? "").replace(
    "https://checkout.paystack.com/",
    "",
  );
  expect(reference).toMatch(/^dr_/);
  return { learner, cookie, reference };
}

async function paymentStatus(reference: string) {
  const { data } = await serviceClient()
    .from("payments")
    .select("status")
    .eq("provider_ref", reference)
    .single();
  return data!.status;
}

async function passCount(userId: string) {
  const { count } = await serviceClient()
    .from("learner_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  return count;
}

describe("the webhook when something is off", () => {
  it("answers 500 when Paystack cannot be asked, so Paystack sends it again", async () => {
    const { reference } = await startCheckout("rec-down");
    net.verdicts.set(reference, { status: "success", amount: 120_000 });
    paystackDown = true;
    try {
      expect((await hook(legacySigned(charged(reference)))).status).toBe(500);
    } finally {
      paystackDown = false;
    }
    expect(await paymentStatus(reference)).toBe("pending");
    // The retry, once Paystack answers, settles it.
    expect((await hook(legacySigned(charged(reference)))).status).toBe(200);
    expect(await paymentStatus(reference)).toBe("succeeded");
  });

  it("answers 200 to a paid dr_ reference that is not in our books", async () => {
    const reference = `dr_${crypto.randomUUID().replaceAll("-", "")}`;
    net.verdicts.set(reference, { status: "success", amount: 120_000 });
    expect((await hook(legacySigned(charged(reference)))).status).toBe(200);
  });

  it("answers 200 to an amount that does not match, and settles nothing", async () => {
    const { learner, reference } = await startCheckout("rec-amount");
    net.verdicts.set(reference, { status: "success", amount: 50_000 });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await hook(legacySigned(charged(reference)))).status).toBe(200);
    } finally {
      error.mockRestore();
    }
    expect(await paymentStatus(reference)).toBe("pending");
    expect(await passCount(learner.id)).toBe(0);
  });

  it("gives one pass when the return page and the webhook both settle", async () => {
    const { learner, cookie, reference } = await startCheckout("rec-twice");
    net.verdicts.set(reference, { status: "success", amount: 120_000 });
    const done = () =>
      run(() =>
        doneLoader(
          routeArgs({
            request: getRequest(`/pass/done?reference=${reference}`, cookie),
          }) as never,
        ),
      );
    expect((await doneOf((await done()).data)).state).toBe("paid");
    expect((await hook(legacySigned(charged(reference)))).status).toBe(200);
    expect((await doneOf((await done()).data)).state).toBe("paid");
    expect(await passCount(learner.id)).toBe(1);
  });
});
