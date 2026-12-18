/**
 * Buying a pass through the routes, with Paystack answered by a stub (every
 * other request, Supabase's included, goes through): /pass starts the
 * payment and sends the learner to Paystack with the school's split, the
 * webhook only believes a signed event and asks Paystack again, settling is
 * once only, the return page reads the outcome, and a refund stops the pass.
 * Fresh accounts only, so the seeded personas stay as the other suites
 * expect them.
 */
import { createHmac } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { action as passAction, loader as passLoader } from "~/routes/pass";
import { loader as doneLoader } from "~/routes/pass-done";

import { seededBranchId, serviceClient } from "../db/helpers";
import { withSchools } from "../support/pass-page";
import {
  answerAsPaymentsFunction,
  postPaystackWebhook,
} from "../support/payments-function";
import { TEST_PAYSTACK } from "../support/test-env";
import {
  doneOf,
  getRequest,
  makeAccount,
  postRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

const SECRET = "sk_test_routes123";

/** What the stub says when asked to verify a reference. */
const verdicts = new Map<string, { status: string; amount: number }>();
const initialized: Record<string, unknown>[] = [];
/** References Paystack has a processed refund for (listed by its own id). */
const refunded = new Set<string>();
const ids = new Map<string, number>();
const idOf = (ref: string) => {
  if (!ids.has(ref)) ids.set(ref, 7_000_000 + ids.size);
  return ids.get(ref)!;
};
const realFetch = globalThis.fetch;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeAll(() => {
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const fn = answerAsPaymentsFunction(url, init, {
        secretKey: SECRET,
        base: TEST_PAYSTACK,
      });
      if (fn) return fn;
      if (!url.startsWith(TEST_PAYSTACK)) {
        return realFetch(input, init);
      }
      if (url.endsWith("/transaction/initialize")) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        initialized.push(body);
        return json({
          status: true,
          message: "Authorization URL created",
          data: {
            authorization_url: `https://checkout.paystack.com/${String(body.reference)}`,
            access_code: "test",
            reference: body.reference,
          },
        });
      }
      if (url.includes("/refund?transaction=")) {
        const id = Number(new URL(url).searchParams.get("transaction"));
        const ref = [...ids].find(([, n]) => n === id)?.[0] ?? "";
        return json({
          status: true,
          message: "Refunds retrieved",
          data: refunded.has(ref) ? [{ id: 1, status: "processed" }] : [],
        });
      }
      const ref = decodeURIComponent(
        url.split("/transaction/verify/")[1] ?? "",
      );
      const verdict = verdicts.get(ref);
      if (!verdict) {
        return json(
          { status: false, message: "Transaction reference not found" },
          400,
        );
      }
      return json({
        status: true,
        message: "Verification successful",
        data: {
          id: idOf(ref),
          reference: ref,
          status: verdict.status,
          amount: verdict.amount,
          currency: "KES",
          fees: 1050,
          channel: "mobile_money",
        },
      });
    },
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

/** Paystack's webhook, posted to the Edge Function `payments` (/webhook). */
const webhook = async ({ request }: { request: Request }) =>
  postPaystackWebhook(
    await request.text(),
    request.headers.get("x-paystack-signature"),
    { secretKey: SECRET, base: TEST_PAYSTACK },
  );

const signed = (body: string, key = SECRET) =>
  new Request("http://localhost/api/webhooks/paystack", {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      "x-paystack-signature": createHmac("sha512", key)
        .update(body)
        .digest("hex"),
    },
  });

async function payment(reference: string) {
  const { data } = await serviceClient()
    .from("payments")
    .select("status, amount_kes, school_share_kes, payer_user_id")
    .eq("provider_ref", reference)
    .single();
  return data!;
}

async function passes(userId: string) {
  const { data } = await serviceClient()
    .from("learner_subscriptions")
    .select("id, status, starts_at, ends_at")
    .eq("user_id", userId);
  return data ?? [];
}

async function buy(cookie: string, fields: Record<string, unknown>) {
  return run(() =>
    passAction(
      routeArgs({
        request: postRequest(
          "/pass",
          remixFields({ intent: "buy", level: "", ...fields }),
          cookie,
        ),
        params: {},
      }),
    ),
  );
}

const referenceFrom = (location: string | null) =>
  location?.replace("https://checkout.paystack.com/", "") ?? "";

describe("/pass", () => {
  it("asks a guest to sign in", async () => {
    const out = await run(() =>
      passLoader(
        routeArgs({
          request: getRequest("/pass"),
          params: {},
        }),
      ),
    );
    expect(out.data.state).toBe("signed-out");
  });

  it("offers an enrolled learner their school to renew, and says which pass runs", async () => {
    // Amina: enrolled with Heltz, paid KES 700 through it (local_demo.sql).
    const cookie = await signInCookies("amina@learner.test");
    const out = await run(() =>
      passLoader(
        routeArgs({
          request: getRequest("/pass", cookie),
          params: {},
        }),
      ),
    );
    expect(out.data.state).toBe("ok");
    const page = await withSchools(out.data);
    expect(page.offers).toEqual([
      expect.objectContaining({ code: "HELTZ", price_kes: 700, linked: true }),
    ]);
    expect(page.running).toEqual([
      expect.objectContaining({ name: "Heltz Driving Academy" }),
    ]);
    // Her own track has nothing running: her own month is on sale.
    expect(page.ownEndsAt).toBeNull();
    expect(page.own[0]).toMatchObject({ code: "learner_pass", months: 1 });
  });

  it("finds a school by the code it hands out", async () => {
    const { email } = await makeAccount("code");
    const cookie = await signInCookies(email);
    const out = await run(() =>
      passLoader(
        routeArgs({
          request: getRequest("/pass?code=heltz", cookie),
          params: {},
        }),
      ),
    );
    const page = await withSchools(out.data);
    expect(page.codeOffer).toMatchObject({
      school_name: "Heltz Driving Academy",
      price_kes: 700,
      // A learner Heltz did not bring (owner, 2026-12-05).
      self_enrol_fee_kes: 200,
    });
    expect(page.picked).toMatchObject({
      value: "HELTZ",
      label: "Heltz Driving Academy",
    });
    expect(page.fee).toBe(200);
  });
});

describe("paying, the webhook and the return page", () => {
  let learner = { email: "", id: "" };
  let cookie = "";
  let schoolRef = "";
  let ownRef = "";

  beforeAll(async () => {
    learner = await makeAccount("payer");
    cookie = await signInCookies(learner.email);
  });

  it("sends a self-joined learner's school pass to Paystack with the fee in DriveRush's share", async () => {
    const cbd = await seededBranchId("heltz", "Nairobi CBD");
    const out = await buy(cookie, {
      plan: "school_pass",
      schoolCode: "HELTZ",
      branchId: cbd,
    });
    expect(out.status).toBe(302);
    schoolRef = referenceFrom(out.headers.get("location"));
    expect(schoolRef).toMatch(/^dr_/);
    expect(initialized.at(-1)).toMatchObject({
      reference: schoolRef,
      // Heltz's KES 700 and the KES 200 self-enrolment fee; DriveRush
      // keeps its 25% (KES 175) and 194 of the fee, leaving 6 for
      // Paystack's fee.
      amount: 90000,
      currency: "KES",
      subaccount: "ACCT_local_heltz",
      transaction_charge: 36900,
      bearer: "subaccount",
      email: learner.email,
    });
    expect(await payment(schoolRef)).toMatchObject({
      status: "pending",
      school_share_kes: 531,
    });
  });

  it("refuses a webhook Paystack did not sign", async () => {
    const body = JSON.stringify({
      event: "charge.success",
      data: { reference: schoolRef },
    });
    const out = await run(() =>
      webhook(
        routeArgs({
          request: signed(body, "sk_test_wrong"),
          params: {},
        }),
      ),
    );
    expect(out.status).toBe(401);
    expect((await payment(schoolRef)).status).toBe("pending");
  });

  it("settles once on a signed charge.success, after asking Paystack", async () => {
    verdicts.set(schoolRef, { status: "success", amount: 90000 });
    const body = JSON.stringify({
      event: "charge.success",
      data: { reference: schoolRef, amount: 1 },
    });
    for (let i = 0; i < 2; i++) {
      const out = await run(() =>
        webhook(routeArgs({ request: signed(body), params: {} })),
      );
      expect(out.status).toBe(200);
    }
    expect((await payment(schoolRef)).status).toBe("succeeded");
    expect(await passes(learner.id)).toHaveLength(1);
  });

  it("tells the learner on the return page", async () => {
    const out = await run(() =>
      doneLoader(
        routeArgs({
          request: getRequest(
            `/pass/done?reference=${schoolRef}&level=drive-straight`,
            cookie,
          ),
          params: {},
        }),
      ),
    );
    const d = await doneOf(out.data);
    expect(d).toMatchObject({ state: "paid", back: "drive-straight" });
    expect(d.passEndsAt).not.toBeNull();
  });

  it("says a payment the learner gave up on did not go through", async () => {
    const out = await buy(cookie, { plan: "learner_pass" });
    ownRef = referenceFrom(out.headers.get("location"));
    expect(initialized.at(-1)).toMatchObject({ amount: 120000 });
    expect(initialized.at(-1)).not.toHaveProperty("subaccount");
    verdicts.set(ownRef, { status: "abandoned", amount: 120000 });
    const done = await run(() =>
      doneLoader(
        routeArgs({
          request: getRequest(`/pass/done?reference=${ownRef}`, cookie),
          params: {},
        }),
      ),
    );
    expect((await doneOf(done.data)).state).toBe("failed");
    expect((await payment(ownRef)).status).toBe("failed");
  });

  it("shows nobody else's payment", async () => {
    const other = await signInCookies("esther@learner.test");
    const out = await run(() =>
      doneLoader(
        routeArgs({
          request: getRequest(`/pass/done?reference=${schoolRef}`, other),
          params: {},
        }),
      ),
    );
    expect(out.data.state).toBe("missing");
  });

  it("stops the pass when Paystack reports a refund", async () => {
    // Paystack's refund list says so too: a webhook alone is not believed.
    refunded.add(schoolRef);
    const body = JSON.stringify({
      event: "refund.processed",
      data: { status: "processed", transaction_reference: schoolRef },
    });
    const out = await run(() =>
      webhook(routeArgs({ request: signed(body), params: {} })),
    );
    expect(out.status).toBe(200);
    expect((await payment(schoolRef)).status).toBe("refunded");
    expect((await passes(learner.id))[0]?.status).toBe("cancelled");
  });

  it("ignores events about payments that are not ours", async () => {
    const body = JSON.stringify({
      event: "charge.success",
      data: { reference: "T123456" },
    });
    const out = await run(() =>
      webhook(routeArgs({ request: signed(body), params: {} })),
    );
    expect(out.status).toBe(200);
  });
});
