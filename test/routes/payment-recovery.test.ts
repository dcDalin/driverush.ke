/**
 * When a payment's news goes wrong: Paystack down when the webhook asks it
 * (500, so Paystack sends the event again), a reference that is not in our
 * books, an amount that does not match, the webhook and the return page
 * both settling, the timestamped `Paystack-Signature` with the webhook
 * secret set, and the nightly job settling a payment whose webhook never
 * came. Paystack and Mailpit are stubbed; fresh accounts only.
 */
import { createHmac } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { loader as nightly } from "~/routes/api/cron.nightly";
import { action as webhook } from "~/routes/api/webhooks.paystack";
import { action as passAction } from "~/routes/pass";
import { loader as doneLoader } from "~/routes/pass-done";

import { serviceClient } from "../db/helpers";
import { makeAccount, rawPost, SECRET, stubNetwork } from "../security/support";
import {
  getRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

// Read once per test file (env.server caches it): set before any request.
const WHSEC = "whsec_routesRecovery+/=";
const CRON = "cron-secret-for-the-routes-suite";
process.env.PAYSTACK_WEBHOOK_SECRET = WHSEC;
process.env.CRON_SECRET = CRON;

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
      if (paystackDown && url.includes("api.paystack.co/transaction/verify/")) {
        return new Response("Bad gateway", { status: 502 });
      }
      if (url.startsWith("https://api.paystack.co/settlement")) {
        return Response.json({ status: true, message: "ok", data: [] });
      }
      return stubbed(input, init);
    },
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
  delete process.env.PAYSTACK_WEBHOOK_SECRET;
  delete process.env.CRON_SECRET;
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

const timestamped = (body: string, t = Math.floor(Date.now() / 1000)) =>
  new Request("http://localhost/api/webhooks/paystack", {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      "Paystack-Signature": `t=${t},v1=whk_1:${createHmac("sha512", WHSEC)
        .update(`${t}.${body}`)
        .digest("hex")}`,
    },
  });

const charged = (reference: string) =>
  JSON.stringify({ event: "charge.success", data: { reference } });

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
    expect((await done()).data.state).toBe("paid");
    expect((await hook(legacySigned(charged(reference)))).status).toBe(200);
    expect((await done()).data.state).toBe("paid");
    expect(await passCount(learner.id)).toBe(1);
  });
});

describe("the timestamped signature, with the webhook secret set", () => {
  it("accepts a fresh Paystack-Signature", async () => {
    const { reference } = await startCheckout("rec-v1");
    net.verdicts.set(reference, { status: "success", amount: 120_000 });
    expect((await hook(timestamped(charged(reference)))).status).toBe(200);
    expect(await paymentStatus(reference)).toBe("succeeded");
  });

  it("refuses a stale one with 401, even beside a good legacy signature", async () => {
    const { reference } = await startCheckout("rec-stale");
    net.verdicts.set(reference, { status: "success", amount: 120_000 });
    const body = charged(reference);
    const old = Math.floor(Date.now() / 1000) - 3600;
    expect((await hook(timestamped(body, old))).status).toBe(401);
    const both = timestamped(body, old);
    both.headers.set(
      "x-paystack-signature",
      legacySigned(body).headers.get("x-paystack-signature")!,
    );
    expect((await hook(both)).status).toBe(401);
    expect(await paymentStatus(reference)).toBe("pending");
  });
});

describe("/api/cron/nightly", () => {
  const call = (secret: string) =>
    nightly(
      routeArgs({
        request: new Request("http://localhost/api/cron/nightly", {
          headers: { Authorization: `Bearer ${secret}` },
        }),
      }) as never,
    ) as Promise<Response>;

  async function startedMinutesAgo(reference: string, minutes: number) {
    const { error } = await serviceClient()
      .from("payments")
      .update({
        created_at: new Date(Date.now() - minutes * 60_000).toISOString(),
      })
      .eq("provider_ref", reference);
    if (error) throw error;
  }

  it("refuses a caller without the cron secret", async () => {
    expect((await call("not-the-secret")).status).toBe(401);
  });

  it("settles a payment pending over 30 minutes that Paystack says succeeded, and leaves a 5-minute one", async () => {
    const stale = await startCheckout("rec-stale-pay");
    const fresh = await startCheckout("rec-fresh-pay");
    net.verdicts.set(stale.reference, { status: "success", amount: 120_000 });
    net.verdicts.set(fresh.reference, { status: "success", amount: 120_000 });
    await startedMinutesAgo(stale.reference, 45);
    await startedMinutesAgo(fresh.reference, 5);

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let res: Response;
    try {
      res = await call(CRON);
    } finally {
      error.mockRestore();
    }
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      pending: { checked: number; paid: number };
    };
    expect(body.ok).toBe(true);
    expect(body.pending.checked).toBeGreaterThanOrEqual(1);
    expect(body.pending.paid).toBeGreaterThanOrEqual(1);

    expect(await paymentStatus(stale.reference)).toBe("succeeded");
    expect(await passCount(stale.learner.id)).toBe(1);
    expect(await paymentStatus(fresh.reference)).toBe("pending");
    expect(await passCount(fresh.learner.id)).toBe(0);
  });
});
