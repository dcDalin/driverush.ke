import { assertEquals } from "@std/assert";

import type { Json } from "../_shared/database.types.ts";
import {
  importPayouts,
  type JobDeps,
  nairobiDaysAgo,
  reconcile,
  type SettlementRecord,
} from "./jobs.ts";

const BASE = "http://127.0.0.1:5999";
const envelope = (data: unknown) =>
  Response.json({ status: true, message: "ok", data });

type Verdict = { status: string; amount: number; currency?: string };

/** Each stand-in school's subaccount number (Paystack files payouts under it). */
const NUMBERS: Record<string, number> = { ACCT_school: 2923397, ACCT_two: 41 };

/**
 * A stand-in Paystack: verify answers from `verdicts`, payouts from
 * `payouts` (keyed by the `subaccount` filter: `none` or a number; a filter
 * it does not know answers `ignored`, as if Paystack dropped it).
 */
function paystack(
  verdicts: Record<string, Verdict | "down">,
  payouts: Record<string, unknown[]> = {},
  references: Record<string, string[]> = {},
  ignored: unknown[] = [],
) {
  const asked: string[] = [];
  const fetchFn: typeof fetch = (input) => {
    const url = new URL(String(input));
    asked.push(`${url.pathname}${url.search}`);
    const verify = url.pathname.match(/^\/transaction\/verify\/(.+)$/);
    if (verify) {
      const ref = decodeURIComponent(verify[1] ?? "");
      const verdict = verdicts[ref];
      if (!verdict || verdict === "down")
        return Promise.resolve(new Response("down", { status: 502 }));
      return Promise.resolve(
        envelope({
          id: 1,
          reference: ref,
          status: verdict.status,
          amount: verdict.amount,
          currency: verdict.currency ?? "KES",
          fees: 1800,
        }),
      );
    }
    const refs = url.pathname.match(/^\/settlement\/(.+)\/transactions$/);
    if (refs)
      return Promise.resolve(
        envelope(
          (references[refs[1] ?? ""] ?? []).map((reference) => ({ reference })),
        ),
      );
    if (url.pathname === "/bank")
      return Promise.resolve(
        envelope([
          { name: "KCB Bank", code: "01", type: "kepss", active: true },
          { name: "Equity Bank", code: "68", type: "kepss", active: true },
          { name: "M-PESA", code: "MPESA", type: "mobile_money", active: true },
        ]),
      );
    const sub = url.pathname.match(/^\/subaccount\/(.+)$/);
    if (sub) {
      const code = decodeURIComponent(sub[1] ?? "");
      return Promise.resolve(
        code in NUMBERS
          ? envelope({ id: NUMBERS[code], subaccount_code: code })
          : new Response("no", { status: 404 }),
      );
    }
    if (url.pathname === "/settlement")
      return Promise.resolve(
        envelope(payouts[url.searchParams.get("subaccount") ?? ""] ?? ignored),
      );
    return Promise.resolve(new Response("no", { status: 404 }));
  };
  return { fetchFn, asked };
}

function deps(over: Partial<JobDeps> & { fetchFn: typeof fetch }): JobDeps & {
  settled: string[];
  failed: string[];
  recorded: SettlementRecord[];
  banks: Json[];
  lines: string[];
} {
  const settled: string[] = [];
  const failed: string[] = [];
  const recorded: SettlementRecord[] = [];
  const banks: Json[] = [];
  const lines: string[] = [];
  const { fetchFn, ...rest } = over;
  return {
    paystack: { secretKey: "sk_test_x", base: BASE, fetch: fetchFn },
    claimChecks: () => Promise.resolve([]),
    settle: ({ reference }) => {
      settled.push(reference);
      return Promise.resolve(null);
    },
    fail: (reference) => {
      failed.push(reference);
      return Promise.resolve();
    },
    payoutAccounts: () => Promise.resolve([]),
    recordedSettlements: () => Promise.resolve([]),
    recordSettlement: (record) => {
      recorded.push(record);
      return Promise.resolve(null);
    },
    recordCheck: () => Promise.resolve(null),
    replaceBanks: (list) => {
      banks.push(list);
      return Promise.resolve(Array.isArray(list) ? list.length : 0);
    },
    sync: {
      paystack: {
        fetch: () => Promise.reject(new Error("not asked")),
        update: () => Promise.reject(new Error("not asked")),
        list: () => Promise.resolve([]),
      },
      db: {
        expected: () => Promise.resolve([]),
        record: () => Promise.resolve(),
        adopt: () => Promise.resolve(false),
        requested: () => Promise.resolve([]),
        done: () => Promise.resolve(),
      },
    },
    now: () => Date.parse("2026-12-09T03:00:00Z"),
    log: (line) => lines.push(line),
    ...rest,
    settled,
    failed,
    recorded,
    banks,
    lines,
  };
}

Deno.test(
  "reconcile: settles the paid, fails the abandoned, waits on the rest",
  async () => {
    const { fetchFn } = paystack({
      dr_paid: { status: "success", amount: 120_000 },
      dr_gone: { status: "abandoned", amount: 120_000 },
      dr_slow: { status: "ongoing", amount: 120_000 },
      dr_down: "down",
    });
    let limit = 0;
    const d = deps({
      fetchFn,
      claimChecks: (n) => {
        limit = n;
        return Promise.resolve(["dr_paid", "dr_gone", "dr_slow", "dr_down"]);
      },
    });
    const tally = await reconcile(d);
    assertEquals(limit, 25);
    assertEquals(tally, {
      task: "reconcile",
      checked: 4,
      paid: 1,
      failed: 1,
      waiting: 2,
      problems: 0,
      subaccounts: { checked: 0, fixed: 0, failed: 0, found: 0 },
    });
    assertEquals(d.settled, ["dr_paid"]);
    assertEquals(d.failed, ["dr_gone"]);
  },
);

Deno.test(
  "reconcile: a payment Paystack says is not in KES is never settled",
  async () => {
    const { fetchFn } = paystack({
      dr_usd: { status: "success", amount: 120_000, currency: "USD" },
    });
    const d = deps({ fetchFn, claimChecks: () => Promise.resolve(["dr_usd"]) });
    const tally = await reconcile(d);
    assertEquals(d.settled, []);
    assertEquals(tally.waiting, 1);
  },
);

Deno.test(
  "reconcile: a refused settle or a broken call is a problem, and the run goes on",
  async () => {
    const { fetchFn } = paystack({
      dr_a: { status: "success", amount: 120_000 },
      dr_b: { status: "success", amount: 120_000 },
    });
    const d = deps({
      fetchFn,
      claimChecks: () => Promise.resolve(["dr_a", "dr_b"]),
      settle: ({ reference }) =>
        reference === "dr_a"
          ? Promise.resolve("amount_mismatch")
          : Promise.reject(new Error("db down")),
    });
    const tally = await reconcile(d);
    assertEquals(tally.problems, 2);
    assertEquals(tally.checked, 2);
    assertEquals(d.lines.length, 2);
  },
);

Deno.test(
  "payouts: asks for DriveRush's and each school's, from a week back",
  async () => {
    const { fetchFn, asked } = paystack({});
    const d = deps({
      fetchFn,
      payoutAccounts: () => Promise.resolve(["ACCT_school"]),
    });
    await importPayouts(d);
    const subaccounts = asked
      .filter((a) => a.startsWith("/settlement"))
      .map((a) => new URLSearchParams(a.split("?")[1]).get("subaccount"));
    assertEquals(
      subaccounts,
      ["none", "2923397"],
      "a school's payouts are asked for by its subaccount's number",
    );
    assertEquals(
      new URLSearchParams(asked[0]?.split("?")[1]).get("from"),
      "2026-11-09T00:00:00.000Z",
      "30 days back: as far as the check looks for a sale's payout",
    );
  },
);

Deno.test(
  "payouts: records each new one, with its sales when paid out",
  async () => {
    const { fetchFn, asked } = paystack(
      {},
      {
        none: [
          {
            id: 11,
            status: "success",
            total_amount: 50_000,
            total_fees: 500,
            settlement_date: "2026-12-08T00:00:00Z",
          },
          { id: 12, status: "pending", total_amount: 20_000 },
        ],
      },
      { "11": ["dr_one", "not_ours"] },
    );
    const d = deps({ fetchFn });
    const result = await importPayouts(d);
    assertEquals(result, {
      task: "daily",
      imported: 2,
      known: 0,
      problems: 0,
      banks: 2,
    });
    const paid = d.recorded[0];
    assertEquals(paid?.paystackId, "11");
    assertEquals(paid?.subaccount, "");
    assertEquals(paid?.amountKes, 500);
    assertEquals(paid?.feesKes, 5);
    assertEquals(paid?.settledOn, "2026-12-08");
    assertEquals(paid?.paymentRefs, ["dr_one"]);
    assertEquals((paid?.raw as { [k: string]: Json })?.id, 11);
    assertEquals(
      d.recorded[1]?.paymentRefs,
      [],
      "a pending payout has no sales yet",
    );
    assertEquals(
      asked.filter((a) => a.includes("/transactions")).length,
      1,
      "only the paid payout's sales are asked for",
    );
  },
);

Deno.test(
  "payouts: one already recorded as paid is not asked about again",
  async () => {
    const { fetchFn, asked } = paystack(
      {},
      { none: [{ id: 11, status: "success", total_amount: 50_000 }] },
    );
    const d = deps({
      fetchFn,
      recordedSettlements: (ids) => Promise.resolve(ids),
    });
    const result = await importPayouts(d);
    assertEquals(result, {
      task: "daily",
      imported: 0,
      known: 1,
      problems: 0,
      banks: 2,
    });
    assertEquals(d.recorded, []);
    assertEquals(asked.filter((a) => a.includes("/transactions")).length, 0);
  },
);

Deno.test(
  "payouts: a school's are recorded on its subaccount, with its sales",
  async () => {
    const { fetchFn } = paystack(
      {},
      {
        none: [{ id: 11, status: "success", total_amount: 5_470 }],
        "2923397": [
          {
            id: 21,
            status: "success",
            total_amount: 6_350,
            total_fees: 0,
            settlement_date: "2026-12-13T00:00:00Z",
          },
        ],
      },
      { "21": ["dr_school_pass"] },
    );
    const d = deps({
      fetchFn,
      payoutAccounts: () => Promise.resolve(["ACCT_school"]),
    });
    const result = await importPayouts(d);
    assertEquals(result.imported, 2);
    assertEquals(result.problems, 0);
    const school = d.recorded.find((r) => r.paystackId === "21");
    assertEquals(school?.subaccount, "ACCT_school");
    assertEquals(school?.amountKes, 63.5);
    assertEquals(school?.paymentRefs, ["dr_school_pass"]);
  },
);

Deno.test(
  "payouts: DriveRush's own payouts are never put on a school",
  async () => {
    const own = [{ id: 11, status: "success", total_amount: 5_470 }];
    // Paystack drops a filter it does not know and answers the main list.
    const { fetchFn } = paystack({}, { none: own }, {}, own);
    const d = deps({
      fetchFn,
      payoutAccounts: () => Promise.resolve(["ACCT_two"]),
    });
    const result = await importPayouts(d);
    assertEquals(result.problems, 1);
    assertEquals(
      d.recorded.map((r) => r.subaccount),
      [""],
      "only DriveRush's own record",
    );
  },
);

Deno.test(
  "payouts: without DriveRush's own list, no school's is recorded",
  async () => {
    const { fetchFn } = paystack(
      {},
      { "2923397": [{ id: 21, status: "success", total_amount: 6_350 }] },
    );
    const d = deps({
      fetchFn: (input, init) =>
        String(input).includes("subaccount=none")
          ? Promise.resolve(new Response("down", { status: 502 }))
          : fetchFn(input, init),
      payoutAccounts: () => Promise.resolve(["ACCT_school"]),
    });
    const result = await importPayouts(d);
    assertEquals(result.problems, 1);
    assertEquals(d.recorded, []);
  },
);

Deno.test(
  "payouts: the two-hourly run leaves the banks to the daily one",
  async () => {
    const { fetchFn, asked } = paystack({}, { none: [] });
    const d = deps({ fetchFn });
    const result = await importPayouts(d, "payouts");
    assertEquals(result, {
      task: "payouts",
      imported: 0,
      known: 0,
      problems: 0,
      banks: 0,
    });
    assertEquals(
      asked.filter((a) => a.startsWith("/bank")),
      [],
    );
  },
);

Deno.test(
  "payouts: a school Paystack will not list is a problem; the others go on",
  async () => {
    const { fetchFn } = paystack({}, { none: [] });
    const broken: typeof fetch = (input, init) =>
      String(input).includes("ACCT_bad")
        ? Promise.resolve(new Response("no", { status: 400 }))
        : fetchFn(input, init);
    const d = deps({
      fetchFn: broken,
      payoutAccounts: () => Promise.resolve(["ACCT_bad"]),
    });
    const result = await importPayouts(d);
    assertEquals(result.problems, 1);
  },
);

Deno.test(
  "daily: Paystack's Kenyan banks replace the forms' list, mobile money left out",
  async () => {
    const { fetchFn } = paystack({});
    const d = deps({ fetchFn });
    const result = await importPayouts(d);
    assertEquals(result.banks, 2);
    assertEquals(d.banks, [
      [
        { code: "68", name: "Equity Bank" },
        { code: "01", name: "KCB Bank" },
      ],
    ]);
  },
);

Deno.test(
  "daily: Paystack not listing its banks is a problem; the list stays",
  async () => {
    const { fetchFn } = paystack({});
    const d = deps({
      fetchFn: (input, init) =>
        String(input).includes("/bank")
          ? Promise.resolve(new Response("down", { status: 502 }))
          : fetchFn(input, init),
    });
    const result = await importPayouts(d);
    assertEquals(result.banks, 0);
    assertEquals(result.problems, 1);
    assertEquals(d.banks, []);
  },
);

Deno.test("Nairobi's date, a number of days back", () => {
  // 22:00 UTC is already the next day in Nairobi.
  assertEquals(
    nairobiDaysAgo(Date.parse("2026-12-08T22:00:00Z"), 0),
    "2026-12-09",
  );
  assertEquals(
    nairobiDaysAgo(Date.parse("2026-12-08T22:00:00Z"), 7),
    "2026-12-02",
  );
});
