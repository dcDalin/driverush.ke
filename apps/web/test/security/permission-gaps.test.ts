/**
 * Pen test: the refusals the app itself enforces (2026-12-05, the
 * permission audit before going live), tried as the person one step below
 * the one allowed, with the database checked afterwards, not only the
 * answer:
 *
 *   - a refund goes to Paystack only for DriveRush su, and only for
 *     DriveRush's own pass; staff, and su on a school's pass, never reach
 *     Paystack;
 *   - the books (adjust, reverse, close, reopen) are su's alone;
 *   - every school action outside staff's short list is refused to staff,
 *     the school's bank above all;
 *   - the Money page is the owner's: a branch admin gets "owner only".
 */
import { beforeAll, describe, expect, it } from "vitest";

import { loader as moneyLoader } from "~/routes/school/money";

import { serviceClient } from "../db/helpers";
import {
  getRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "../routes/harness";
import {
  makeAccount,
  postConsole,
  postSchool,
  rawPost,
  stubNetwork,
} from "./support";

let net: ReturnType<typeof stubNetwork>;
let heltz = "";
const cookie: Record<string, string> = {};

beforeAll(async () => {
  net = stubNetwork();
  const { data } = await serviceClient()
    .from("schools")
    .select("id")
    .eq("slug", "heltz")
    .single();
  heltz = data!.id;
  for (const email of [
    "su@driverush.test",
    "admin@driverush.test",
    "owner@heltz.test",
    "westlands.admin@heltz.test",
  ]) {
    cookie[email] = await signInCookies(email);
  }
});

/** A settled payment of a fresh learner's: DriveRush's own pass, or a school's. */
async function settledPayment(label: string, schoolId: string | null) {
  const learner = await makeAccount(label);
  const reference = `dr_sec_${crypto.randomUUID().replaceAll("-", "")}`;
  const { data, error } = await serviceClient()
    .from("payments")
    .insert({
      payer_user_id: learner.id,
      school_id: schoolId,
      amount_kes: schoolId ? 700 : 1200,
      driverush_share_kes: schoolId ? 300 : 1200,
      school_share_kes: schoolId ? 400 : 0,
      provider: "paystack",
      provider_ref: reference,
      status: "succeeded",
      settled_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function paymentStatus(id: string) {
  const { data } = await serviceClient()
    .from("payments")
    .select("status")
    .eq("id", id)
    .single();
  return data?.status;
}

const refund = (paymentId: string, who: string) =>
  postConsole(
    rawPost(
      "/console",
      [
        ["intent", "refund-payment"],
        ["paymentId", paymentId],
      ],
      cookie[who],
    ),
  );

const refundCalls = () =>
  net.paystackCalls.filter((call) => call === "POST /refund");

describe("refunds", () => {
  it("staff who are not su are refused, and Paystack is never asked", async () => {
    const id = await settledPayment("sec-refund-staff", null);
    const before = refundCalls().length;
    const res = await refund(id, "admin@driverush.test");
    expect(res.status).toBe(403);
    expect(refundCalls().length).toBe(before);
    expect(await paymentStatus(id)).toBe("succeeded");
  });

  it("a school owner is refused, and Paystack is never asked", async () => {
    const id = await settledPayment("sec-refund-owner", null);
    const before = refundCalls().length;
    const res = await refund(id, "owner@heltz.test");
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(refundCalls().length).toBe(before);
    expect(await paymentStatus(id)).toBe("succeeded");
  });

  it("su refunding a pass bought through a school is refused before Paystack", async () => {
    const id = await settledPayment("sec-refund-school", heltz);
    const before = refundCalls().length;
    const res = await refund(id, "su@driverush.test");
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(refundCalls().length).toBe(before);
    expect(await paymentStatus(id)).toBe("succeeded");
  });

  it("su refunding DriveRush's own pass asks Paystack once", async () => {
    const id = await settledPayment("sec-refund-su", null);
    const before = refundCalls().length;
    const res = await refund(id, "su@driverush.test");
    expect(res.status).toBe(200);
    expect(refundCalls().length).toBe(before + 1);
  });
});

describe("the books", () => {
  it("staff who are not su change none of them", async () => {
    const lastMonth = new Date();
    lastMonth.setUTCDate(1);
    lastMonth.setUTCMonth(lastMonth.getUTCMonth() - 1);
    const month = lastMonth.toISOString().slice(0, 10);
    const { count: before } = await serviceClient()
      .from("journal_entries")
      .select("id", { count: "exact", head: true });
    for (const fields of [
      {
        intent: "post-adjustment",
        memo: "A staff adjustment",
        debit: "1000",
        credit: "4000",
        amountKes: 10,
      },
      { intent: "reverse-entry", entryId: crypto.randomUUID(), reason: "x" },
      { intent: "close-period", month, reason: "A staff close" },
      { intent: "reopen-period", month, reason: "A staff reopen" },
    ]) {
      const res = await postConsole(
        rawPost(
          "/console",
          Object.entries(remixFields(fields)),
          cookie["admin@driverush.test"],
        ),
      );
      expect(res.status, fields.intent).toBe(403);
    }
    const { count: after } = await serviceClient()
      .from("journal_entries")
      .select("id", { count: "exact", head: true });
    expect(after).toBe(before);
  });
});

describe("staff and what is the school's", () => {
  const at = (id: string) => `/school/${id}`;

  it("staff cannot send a school's bank", async () => {
    const { data: before } = await serviceClient()
      .from("school_payment_settings")
      .select("pending_subaccount_code, paystack_subaccount_code")
      .eq("school_id", heltz)
      .single();
    const calls = net.paystackCalls.length;
    const res = await postSchool(
      heltz,
      rawPost(
        at(heltz),
        Object.entries(
          remixFields({
            intent: "request-bank",
            bankCode: "68",
            accountNumber: "0123454321",
            accountName: "Not The School Ltd",
          }),
        ),
        cookie["admin@driverush.test"],
      ),
    );
    expect(res.status).toBe(403);
    expect(net.paystackCalls.length).toBe(calls);
    const { data: after } = await serviceClient()
      .from("school_payment_settings")
      .select("pending_subaccount_code, paystack_subaccount_code")
      .eq("school_id", heltz)
      .single();
    expect(after).toEqual(before);
  });

  it("every action outside staff's list is refused to staff", async () => {
    // What staff may do is the set-up (branches, team, profile, logo);
    // students, the price, the bank and the owner's word are not theirs.
    for (const intent of [
      "add-student",
      "add-students",
      "release-student",
      "cancel-student",
      "move-student",
      "resend-student",
      "set-pass-price",
      "request-bank",
      "acknowledge-deal",
      "leave-school",
    ]) {
      const res = await postSchool(
        heltz,
        rawPost(
          at(heltz),
          Object.entries(remixFields({ intent })),
          cookie["admin@driverush.test"],
        ),
      );
      expect(res.status, intent).toBe(403);
    }
  });
});

describe("the Money page", () => {
  it("is the owner's: a branch admin gets owner only", async () => {
    const admin = await run(() =>
      moneyLoader(
        routeArgs({
          request: getRequest(
            `/school/${heltz}/money`,
            cookie["westlands.admin@heltz.test"],
          ),
          params: { schoolId: heltz },
        }),
      ),
    );
    expect(admin.data).toEqual({ state: "owner-only" });
    const owner = await run(() =>
      moneyLoader(
        routeArgs({
          request: getRequest(
            `/school/${heltz}/money`,
            cookie["owner@heltz.test"],
          ),
          params: { schoolId: heltz },
        }),
      ),
    );
    expect(owner.data.state).not.toBe("owner-only");
  });
});
