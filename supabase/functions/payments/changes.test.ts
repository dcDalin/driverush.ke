import { assertEquals } from "@std/assert";

import type { CheckoutRequest } from "../_shared/contracts/payments.ts";
import {
  PaystackError,
  type SubaccountDetails,
} from "../_shared/paystack/client.ts";
import {
  bankLabel,
  bankStatus,
  callbackFor,
  type ChangeDeps,
  checkout,
  Refused,
  refund,
  requestBank,
  reviewBank,
  setBank,
  type StartedCheckout,
  syncSplit,
} from "./changes.ts";
import type { ExpectedRow } from "./paystack-sync.ts";

const SCHOOL = "8c1f2a34-5b6c-4d7e-8f90-a1b2c3d4e5f6";
const BANK = {
  schoolId: SCHOOL,
  bankCode: "68",
  accountNumber: "0123456789",
  accountName: "Heltz Driving School",
};
const OWNER = { userId: "owner-1", role: "user" };
const SU = { userId: "s1", role: "driverush_su" };
const ADMIN = { userId: "s2", role: "driverush_admin" };

const STARTED: StartedCheckout = {
  payment_id: "p1",
  reference: "dr_ref1",
  amount_kes: 800,
  email: "learner@example.com",
  school_id: null,
  school_name: null,
  checkout_url: null,
};

/** Fakes for every dep; `calls` says what ran, in order. */
function fakes(
  over: {
    started?: StartedCheckout | Refused;
    subaccount?: string | null;
    initialize?: "refuse" | "down";
    subaccountMade?: "refuse";
    role?: string | null;
    requestBank?: string | null | Refused;
    /** What school_bank_send_blocked answers (null by default). */
    bankBlocked?: string | null;
    setPayments?: string | null | Refused;
    reviewed?: string | null;
    refundRef?: string | null | Refused;
    refundPaystack?: "refuse";
    bankCode?: string | null;
    fetched?: "refuse";
    /** What paystack_expected answers (none by default). */
    expected?: ExpectedRow[];
    updated?: "refuse";
  } = {},
) {
  const calls: string[] = [];
  const initialized: Array<Record<string, unknown>> = [];
  const failed: Array<{ reference: string; raw: unknown }> = [];
  const made: Array<Record<string, unknown>> = [];
  /** Paystack updates: code, DriveRush's percentage, on or off. */
  const updates: string[] = [];
  const answer = <T>(value: T | Refused): Promise<T> =>
    value instanceof Refused ? Promise.reject(value) : Promise.resolve(value);
  const deps: ChangeDeps = {
    siteUrl: "https://driverush.ke",
    paystack: {
      initialize: (input) => {
        calls.push("paystack.initialize");
        initialized.push(input as unknown as Record<string, unknown>);
        if (over.initialize === "refuse")
          return Promise.reject(new PaystackError("Invalid split", 400));
        if (over.initialize === "down")
          return Promise.reject(new TypeError("fetch failed"));
        return Promise.resolve({
          authorization_url: "https://checkout.paystack.com/abc",
        });
      },
      createSubaccount: (input) => {
        calls.push("paystack.createSubaccount");
        made.push(input as unknown as Record<string, unknown>);
        if (over.subaccountMade === "refuse")
          return Promise.reject(
            new PaystackError("Account number is invalid", 400),
          );
        return Promise.resolve({ subaccount_code: "ACCT_new" });
      },
      fetchSubaccount: (code) => {
        calls.push(`paystack.fetchSubaccount ${code}`);
        if (over.fetched === "refuse")
          return Promise.reject(new PaystackError("Subaccount not found", 404));
        return Promise.resolve({
          subaccount_code: code,
          business_name: "Heltz Driving School",
          settlement_bank: "Equity Bank Kenya Ltd",
          account_number: "0123456789",
          account_name: null,
          is_verified: false,
          active: true,
          percentage_charge: 40,
        });
      },
      refund: (reference) => {
        calls.push(`paystack.refund ${reference}`);
        if (over.refundPaystack === "refuse")
          return Promise.reject(
            new PaystackError("Transaction has been fully reversed", 400),
          );
        return Promise.resolve();
      },
    },
    sync: {
      paystack: {
        fetch: (code) =>
          Promise.resolve({
            subaccount_code: code,
            percentage_charge: 0,
            active: true,
            is_verified: false,
          }),
        update: (code, details: SubaccountDetails) => {
          calls.push(`paystack.update ${code}`);
          if (over.updated === "refuse")
            return Promise.reject(
              new PaystackError("Subaccount not found", 404),
            );
          updates.push(
            `${code} ${details.percent}% ${details.active ? "on" : "off"}`,
          );
          return Promise.resolve({
            subaccount_code: code,
            percentage_charge: details.percent,
            active: details.active,
          });
        },
        list: () => Promise.resolve([]),
      },
      db: {
        expected: (schoolId) => {
          calls.push(`sync ${schoolId}`);
          return Promise.resolve(over.expected ?? []);
        },
        record: () => Promise.resolve(),
        adopt: () => Promise.resolve(false),
        requested: () => Promise.resolve([]),
        done: () => Promise.resolve(),
      },
    },
    asCaller: {
      startCheckout: () => {
        calls.push("startCheckout");
        return answer(over.started ?? STARTED);
      },
      schoolRole: () =>
        Promise.resolve(over.role === undefined ? "owner" : over.role),
      setSchoolPayments: () => {
        calls.push("setSchoolPayments");
        return answer(
          over.setPayments === undefined ? "ACCT_old" : over.setPayments,
        );
      },
      reviewBank: () => {
        calls.push("reviewBank");
        return Promise.resolve(
          over.reviewed === undefined ? "ACCT_old" : over.reviewed,
        );
      },
      refundReference: () => {
        calls.push("refundReference");
        return answer(over.refundRef === undefined ? "T123" : over.refundRef);
      },
      bankCodeOf: () =>
        Promise.resolve(
          over.bankCode === undefined ? "ACCT_pending" : over.bankCode,
        ),
    },
    service: {
      banks: () => Promise.resolve([{ code: "68", name: "Equity Bank" }]),
      schoolDetails: () =>
        Promise.resolve({
          business_name: "Heltz Driving School",
          contact_email: "owner@heltz.test",
          contact_name: "Wanjiku Owner",
          contact_phone: "+254700000000",
          school_code: "HELTZ",
          percent: 40,
        }),
      recordSubaccount: (input) => {
        calls.push(`recordSubaccount ${input.code} ${input.source}`);
        return Promise.resolve();
      },
      subaccountOf: () =>
        Promise.resolve(
          over.subaccount === undefined ? "ACCT_school" : over.subaccount,
        ),
      shareOf: () => Promise.resolve(200),
      recordCheckoutUrl: (_reference, url) => {
        calls.push(`recordCheckoutUrl ${url}`);
        return Promise.resolve();
      },
      failPayment: (reference, raw) => {
        failed.push({ reference, raw });
        return Promise.resolve();
      },
      bankSendBlocked: (schoolId) => {
        calls.push(`bankSendBlocked ${schoolId}`);
        return Promise.resolve(over.bankBlocked ?? null);
      },
      requestBank: (input) => {
        calls.push(`requestBank ${input.actorId} ${input.bankLabel}`);
        return answer(
          over.requestBank === undefined ? "ACCT_old" : over.requestBank,
        );
      },
    },
    log: () => {},
  };
  return { deps, calls, initialized, failed, made, updates };
}

const OWN: CheckoutRequest = {
  plan: "learner_pass",
  origin: "https://driverush.ke",
  level: "u2-roundabouts",
};

Deno.test("callback: the site's own /pass/done, with the level", () => {
  assertEquals(
    callbackFor("https://driverush.ke", "https://driverush.ke", "u1-l2"),
    "https://driverush.ke/pass/done?level=u1-l2",
  );
  assertEquals(
    callbackFor("https://evil.example", "https://driverush.ke"),
    null,
  );
  assertEquals(
    callbackFor("http://localhost:5739", "https://driverush.ke"),
    null,
  );
  assertEquals(
    callbackFor("http://localhost:5739", "http://localhost:5730"),
    "http://localhost:5739/pass/done",
    "a local stack's e2e server runs on its own port",
  );
  assertEquals(
    callbackFor("https://localhost:5739", "http://localhost:5730"),
    null,
  );
});

Deno.test(
  "checkout: DriveRush's own pass goes to Paystack's page",
  async () => {
    const { deps, calls, initialized } = fakes();
    const result = await checkout(OWN, deps);
    assertEquals(result, {
      ok: true,
      url: "https://checkout.paystack.com/abc",
      reference: "dr_ref1",
    });
    assertEquals(calls, [
      "startCheckout",
      "paystack.initialize",
      "recordCheckoutUrl https://checkout.paystack.com/abc",
    ]);
    assertEquals(
      initialized[0]?.callbackUrl,
      "https://driverush.ke/pass/done?level=u2-roundabouts",
    );
    assertEquals(initialized[0]?.split, undefined);
  },
);

Deno.test(
  "checkout: a school pass splits to the school's subaccount",
  async () => {
    const { deps, initialized } = fakes({
      started: { ...STARTED, school_id: SCHOOL, school_name: "Heltz" },
    });
    await checkout(
      { plan: "school_pass", schoolCode: "HELTZ", origin: OWN.origin },
      deps,
    );
    assertEquals(initialized[0]?.split, {
      subaccount: "ACCT_school",
      driverushShareKes: 200,
    });
  },
);

Deno.test("checkout: a try still waiting goes back to its page", async () => {
  const { deps, calls } = fakes({
    started: { ...STARTED, checkout_url: "https://checkout.paystack.com/old" },
  });
  const result = await checkout(OWN, deps);
  assertEquals(result.ok && result.url, "https://checkout.paystack.com/old");
  assertEquals(calls, ["startCheckout"]);
});

Deno.test(
  "checkout: another site's origin is refused before anything",
  async () => {
    const { deps, calls } = fakes();
    const result = await checkout(
      { ...OWN, origin: "https://evil.example" },
      deps,
    );
    assertEquals(result, { ok: false, refusal: { message: "origin" } });
    assertEquals(calls, []);
  },
);

Deno.test("checkout: the database's refusal is said back", async () => {
  const { deps, calls } = fakes({
    started: new Refused({ message: "pass_running", code: "P0001" }),
  });
  const result = await checkout(OWN, deps);
  assertEquals(result, {
    ok: false,
    refusal: { message: "pass_running", code: "P0001" },
  });
  assertEquals(calls, ["startCheckout"]);
});

Deno.test("checkout: a school without a bank fails the try", async () => {
  const { deps, calls, failed } = fakes({
    started: { ...STARTED, school_id: SCHOOL },
    subaccount: null,
  });
  const result = await checkout({ ...OWN, plan: "school_pass" }, deps);
  assertEquals(result, { ok: false, refusal: { message: "no_subaccount" } });
  assertEquals(failed, [
    { reference: "dr_ref1", raw: { why: "no subaccount" } },
  ]);
  assertEquals(calls, ["startCheckout"]);
});

Deno.test("checkout: Paystack refusing or down fails the try", async () => {
  for (const initialize of ["refuse", "down"] as const) {
    const { deps, failed } = fakes({ initialize });
    const result = await checkout(OWN, deps);
    assertEquals(result.ok, false);
    assertEquals(!result.ok && result.refusal.message, "paystack");
    assertEquals(failed[0]?.reference, "dr_ref1");
  }
});

/** A school's subaccount as paystack_expected answers it. */
const row = (
  code: string,
  role: "live" | "pending" | "retired",
  over: Partial<ExpectedRow> = {},
): ExpectedRow => ({
  code,
  school_id: SCHOOL,
  role,
  want_active: role !== "retired",
  percent: 35,
  business_name: "Heltz Driving School",
  contact_email: "owner@heltz.test",
  contact_name: "Wanjiku Owner",
  contact_phone: "+254700000000",
  school_code: "HELTZ",
  split_percent: null,
  active: true,
  is_verified: null,
  applied_hash: null,
  checked_at: null,
  made_at: "2026-12-01T00:00:00Z",
  ...over,
});

Deno.test(
  "bank request: made, recorded, sent with its label, then the school in step",
  async () => {
    const { deps, calls, updates } = fakes({
      expected: [row("ACCT_new", "pending"), row("ACCT_old", "retired")],
    });
    assertEquals(await requestBank(OWNER, BANK, deps), { ok: true });
    assertEquals(calls, [
      `bankSendBlocked ${SCHOOL}`,
      "paystack.createSubaccount",
      "recordSubaccount ACCT_new bank-request",
      "requestBank owner-1 Equity Bank ••6789",
      `sync ${SCHOOL}`,
      "paystack.update ACCT_new",
      "paystack.update ACCT_old",
    ]);
    // The waiting bank it replaced is switched off at once (no grace).
    assertEquals(updates, ["ACCT_new 35% on", "ACCT_old 35% off"]);
  },
);

Deno.test("bank request: not the owner: Paystack is not asked", async () => {
  const admin = fakes({ role: "admin" });
  assertEquals(await requestBank(OWNER, BANK, admin.deps), {
    ok: false,
    refusal: { message: "forbidden", code: "42501" },
  });
  assertEquals(admin.calls, []);
});

Deno.test(
  "bank request: too soon after the last bank: Paystack is not asked",
  async () => {
    for (const blocked of ["bank_too_soon", "bank_limit"]) {
      const { deps, calls } = fakes({ bankBlocked: blocked });
      assertEquals(await requestBank(OWNER, BANK, deps), {
        ok: false,
        refusal: { message: blocked, code: "P0001" },
      });
      assertEquals(
        calls.filter((c) => c.startsWith("paystack.")),
        [],
        "no subaccount made",
      );
    }
  },
);

Deno.test(
  "bank request: refused by the database, the new subaccount goes off",
  async () => {
    const { deps, updates } = fakes({
      requestBank: new Refused({ message: "bank_limit", code: "P0001" }),
      expected: [row("ACCT_new", "retired")],
    });
    assertEquals(await requestBank(OWNER, BANK, deps), {
      ok: false,
      refusal: { message: "bank_limit", code: "P0001" },
    });
    assertEquals(updates, ["ACCT_new 35% off"]);
  },
);

Deno.test(
  "bank request: Paystack's refusal is said, nothing recorded",
  async () => {
    const { deps, calls } = fakes({ subaccountMade: "refuse" });
    assertEquals(await requestBank(OWNER, BANK, deps), {
      ok: false,
      refusal: { message: "paystack", detail: "Account number is invalid" },
    });
    assertEquals(calls, [
      `bankSendBlocked ${SCHOOL}`,
      "paystack.createSubaccount",
    ]);
  },
);

Deno.test("bank set: su only, before Paystack", async () => {
  const staff = fakes();
  assertEquals(await setBank(ADMIN, { ...BANK, code: "HELTZ" }, staff.deps), {
    ok: false,
    refusal: { message: "forbidden", code: "42501" },
  });
  assertEquals(staff.calls, []);
  const su = fakes();
  assertEquals(await setBank(SU, { ...BANK, code: "HELTZ" }, su.deps), {
    ok: true,
  });
  assertEquals(su.calls, [
    "paystack.createSubaccount",
    "recordSubaccount ACCT_new bank-set",
    "setSchoolPayments",
    `sync ${SCHOOL}`,
  ]);
});

Deno.test(
  "bank set: refused by the database, the school still put in step",
  async () => {
    const { deps, calls } = fakes({
      setPayments: new Refused({ message: "forbidden", code: "42501" }),
    });
    const result = await setBank(SU, { ...BANK, code: "HELTZ" }, deps);
    assertEquals(result.ok, false);
    assertEquals(calls.at(-1), `sync ${SCHOOL}`);
  },
);

Deno.test(
  "bank review: then the school in step; a made-up code never reaches Paystack",
  async () => {
    const real = fakes({
      expected: [row("ACCT_live", "live"), row("ACCT_old", "retired")],
    });
    assertEquals(
      await reviewBank(
        { schoolId: SCHOOL, approve: true, note: null },
        real.deps,
      ),
      { ok: true },
    );
    assertEquals(real.updates, ["ACCT_live 35% on", "ACCT_old 35% off"]);
    const demo = fakes({ expected: [row("ACCT_demo_heltz", "retired")] });
    await reviewBank(
      { schoolId: SCHOOL, approve: false, note: "Wrong name" },
      demo.deps,
    );
    assertEquals(demo.updates, []);
  },
);

Deno.test(
  "bank review: Paystack refusing still approves (the sweep tries again)",
  async () => {
    const { deps } = fakes({
      expected: [row("ACCT_live", "live")],
      updated: "refuse",
    });
    assertEquals(
      await reviewBank({ schoolId: SCHOOL, approve: true, note: null }, deps),
      { ok: true },
    );
  },
);

Deno.test(
  "bank set: the token's role is driverush_su (a bare 'su' is no one)",
  async () => {
    const bare = fakes();
    assertEquals(
      (
        await setBank(
          { userId: "s1", role: "su" },
          { ...BANK, code: "HELTZ" },
          bare.deps,
        )
      ).ok,
      false,
    );
    assertEquals(bare.calls, []);
  },
);

Deno.test(
  "bank request: a bank not on Paystack's list is refused before Paystack",
  async () => {
    const { deps, calls } = fakes();
    assertEquals(await requestBank(OWNER, { ...BANK, bankCode: "999" }, deps), {
      ok: false,
      refusal: { message: "unknown_bank" },
    });
    assertEquals(calls, [`bankSendBlocked ${SCHOOL}`]);
  },
);

Deno.test(
  "bank request: Paystack shows the school's name, its owner and the deal, not the account holder",
  async () => {
    const { deps, made } = fakes();
    await requestBank(
      OWNER,
      { ...BANK, accountName: "Someone Else Ltd" },
      deps,
    );
    assertEquals(made, [
      {
        bankCode: "68",
        accountNumber: "0123456789",
        details: {
          businessName: "Heltz Driving School",
          description: "DriveRush school pass payouts",
          contactEmail: "owner@heltz.test",
          contactName: "Wanjiku Owner",
          contactPhone: "+254700000000",
          percent: 40,
          active: true,
          metadata: {
            schoolId: SCHOOL,
            school: "Heltz Driving School",
            schoolCode: "HELTZ",
            role: "pending",
          },
        },
      },
    ]);
  },
);

Deno.test(
  "bank status: staff read Paystack's side, last four only",
  async () => {
    const { deps, calls } = fakes();
    assertEquals(
      await bankStatus(ADMIN, { schoolId: SCHOOL, which: "pending" }, deps),
      {
        ok: true,
        bankName: "Equity Bank Kenya Ltd",
        accountLast4: "6789",
        accountName: null,
        isVerified: false,
        active: true,
        splitPercent: 40,
      },
    );
    assertEquals(calls, ["paystack.fetchSubaccount ACCT_pending"]);
  },
);

Deno.test(
  "bank status: not staff, no bank, a demo code, Paystack down",
  async () => {
    const owner = fakes();
    assertEquals(
      await bankStatus(OWNER, { schoolId: SCHOOL, which: "live" }, owner.deps),
      { ok: false, refusal: { message: "forbidden", code: "42501" } },
    );
    assertEquals(owner.calls, []);
    const none = fakes({ bankCode: null });
    assertEquals(
      await bankStatus(SU, { schoolId: SCHOOL, which: "live" }, none.deps),
      { ok: false, refusal: { message: "not_found" } },
    );
    const demo = fakes({ bankCode: "ACCT_demo_heltz" });
    const shown = await bankStatus(
      SU,
      { schoolId: SCHOOL, which: "live" },
      demo.deps,
    );
    assertEquals(shown.ok, true);
    assertEquals(demo.calls, []);
    const down = fakes({ fetched: "refuse" });
    assertEquals(
      await bankStatus(SU, { schoolId: SCHOOL, which: "live" }, down.deps),
      {
        ok: false,
        refusal: { message: "paystack", detail: "Subaccount not found" },
      },
    );
  },
);

Deno.test(
  "refund: only what the database hands over goes to Paystack",
  async () => {
    const ok = fakes();
    assertEquals(await refund({ paymentId: SCHOOL }, ok.deps), { ok: true });
    assertEquals(ok.calls, ["refundReference", "paystack.refund T123"]);
    const none = fakes({ refundRef: null });
    assertEquals(await refund({ paymentId: SCHOOL }, none.deps), {
      ok: false,
      refusal: { message: "not_refundable" },
    });
    assertEquals(none.calls, ["refundReference"]);
    const forbidden = fakes({
      refundRef: new Refused({ message: "forbidden", code: "42501" }),
    });
    assertEquals(
      (await refund({ paymentId: SCHOOL }, forbidden.deps)).ok,
      false,
    );
    assertEquals(forbidden.calls, ["refundReference"]);
    const refused = fakes({ refundPaystack: "refuse" });
    assertEquals(await refund({ paymentId: SCHOOL }, refused.deps), {
      ok: false,
      refusal: {
        message: "paystack",
        detail: "Transaction has been fully reversed",
      },
    });
  },
);

Deno.test("a bank's label: its name and the account's last four", () => {
  assertEquals(
    bankLabel([{ code: "68", name: "Equity Bank" }], "68", "0123456789"),
    "Equity Bank ••6789",
  );
  assertEquals(bankLabel([], "99", "0123456789"), "Bank ••6789");
});

Deno.test("split sync: staff only; Paystack's refusal said back", async () => {
  const owner = fakes({ expected: [row("ACCT_live", "live")] });
  assertEquals(await syncSplit(OWNER, { schoolId: SCHOOL }, owner.deps), {
    ok: false,
    refusal: { message: "forbidden", code: "42501" },
  });
  assertEquals(owner.calls, []);
  const staff = fakes({ expected: [row("ACCT_live", "live")] });
  assertEquals(await syncSplit(ADMIN, { schoolId: SCHOOL }, staff.deps), {
    ok: true,
  });
  assertEquals(staff.updates, ["ACCT_live 35% on"]);
  const down = fakes({
    expected: [row("ACCT_live", "live")],
    updated: "refuse",
  });
  assertEquals(await syncSplit(SU, { schoolId: SCHOOL }, down.deps), {
    ok: false,
    refusal: { message: "paystack" },
  });
});

Deno.test("split sync: a demo code is recorded without Paystack", async () => {
  const { deps, calls, updates } = fakes({
    expected: [row("ACCT_demo_heltz", "live")],
  });
  assertEquals(await syncSplit(SU, { schoolId: SCHOOL }, deps), { ok: true });
  assertEquals(calls, [`sync ${SCHOOL}`]);
  assertEquals(updates, []);
});
