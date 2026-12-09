import { describe, expect, it, vi } from "vitest";

import {
  deactivateSubaccount,
  fromSubunits,
  initializeTransaction,
  listKenyanBanks,
  paystackApi,
  PaystackError,
  toSubunits,
} from "./paystack.server";

const SECRET = "sk_test_abc123";
function jsonFetch(body: unknown, status = 200) {
  return vi.fn(
    async (..._args: Parameters<typeof fetch>) =>
      new Response(JSON.stringify(body), { status }),
  );
}

describe("amounts", () => {
  it("turns shillings into subunits and back", () => {
    expect(toSubunits(700)).toBe(70000);
    expect(fromSubunits(1050)).toBe(10.5);
  });
  it("refuses fractions and negatives", () => {
    expect(() => toSubunits(10.5)).toThrow(RangeError);
    expect(() => toSubunits(-1)).toThrow(RangeError);
  });
});

describe("initializeTransaction", () => {
  const ok = {
    status: true,
    message: "Authorization URL created",
    data: {
      authorization_url: "https://checkout.paystack.com/abc",
      access_code: "abc",
      reference: "dr_1",
    },
  };

  it("sends a school pass with the school's subaccount and DriveRush's cut as the charge", async () => {
    const f = jsonFetch(ok);
    const res = await initializeTransaction(
      SECRET,
      {
        email: "learner@example.test",
        amountKes: 700,
        reference: "dr_1",
        callbackUrl: "https://driverush.ke/pass/done",
        split: { subaccount: "ACCT_heltz", driverushShareKes: 300 },
      },
      f,
    );
    expect(res.authorization_url).toBe("https://checkout.paystack.com/abc");
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`${paystackApi()}/transaction/initialize`);
    expect(new Headers(init?.headers).get("authorization")).toBe(
      `Bearer ${SECRET}`,
    );
    expect(JSON.parse(String(init?.body))).toMatchObject({
      amount: 70000,
      currency: "KES",
      subaccount: "ACCT_heltz",
      transaction_charge: 30000,
      bearer: "subaccount",
      channels: ["mobile_money", "card"],
    });
  });

  it("sends a public pass with no split", async () => {
    const f = jsonFetch(ok);
    await initializeTransaction(
      SECRET,
      {
        email: "learner@example.test",
        amountKes: 1200,
        reference: "dr_2",
        callbackUrl: "https://driverush.ke/pass/done",
      },
      f,
    );
    const body = JSON.parse(String(f.mock.calls[0]![1]?.body));
    expect(body.amount).toBe(120000);
    expect(body).not.toHaveProperty("subaccount");
    expect(body).not.toHaveProperty("transaction_charge");
  });

  it("refuses a share that leaves the school nothing", async () => {
    expect(() =>
      initializeTransaction(SECRET, {
        email: "l@example.test",
        amountKes: 300,
        reference: "dr_3",
        callbackUrl: "https://driverush.ke/pass/done",
        split: { subaccount: "ACCT_x", driverushShareKes: 300 },
      }),
    ).toThrow(RangeError);
  });

  it("turns Paystack's refusals into PaystackError", async () => {
    const f = jsonFetch({ status: false, message: "Invalid key" }, 401);
    await expect(
      initializeTransaction(
        SECRET,
        {
          email: "l@example.test",
          amountKes: 1200,
          reference: "dr_4",
          callbackUrl: "https://driverush.ke/pass/done",
        },
        f,
      ),
    ).rejects.toEqual(new PaystackError("Invalid key", 401));
  });
});

describe("listKenyanBanks", () => {
  it("keeps active banks, drops mobile money, sorts by name", async () => {
    const f = jsonFetch({
      status: true,
      message: "Banks retrieved",
      data: [
        {
          name: "Equity Bank Kenya Ltd",
          code: "68",
          type: "kepss",
          active: true,
        },
        { name: "M-PESA", code: "MPESA", type: "mobile_money", active: true },
        { name: "ABSA Bank Kenya", code: "03", type: "kepss", active: true },
        { name: "Closed Bank", code: "99", type: "kepss", active: false },
      ],
    });
    expect(await listKenyanBanks(SECRET, f)).toEqual([
      { name: "ABSA Bank Kenya", code: "03" },
      { name: "Equity Bank Kenya Ltd", code: "68" },
    ]);
  });
});

describe("deactivateSubaccount", () => {
  it("switches the subaccount off with a PUT", async () => {
    const f = jsonFetch({ status: true, message: "Updated", data: {} });
    await deactivateSubaccount(SECRET, "ACCT_old", f);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`${paystackApi()}/subaccount/ACCT_old`);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ active: false });
  });
});
