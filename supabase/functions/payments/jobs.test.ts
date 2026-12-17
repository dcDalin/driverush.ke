import { assertEquals } from "@std/assert";

import type { Json } from "../_shared/database.types.ts";
import {
  checkRun,
  dailyRun,
  type JobDeps,
  type JobOutcome,
  nairobiDaysAgo,
  type PaystackJob,
  QUEUE_JOBS,
  queueRun,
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
    const subSettlement = url.searchParams.get("subaccount_settlement");
    if (url.pathname === "/transaction" && subSettlement)
      return Promise.resolve(
        envelope(
          (references[subSettlement] ?? []).map((reference) => ({
            reference,
            status: "success",
          })),
        ),
      );
    if (url.pathname === "/transaction")
      return Promise.resolve(
        envelope(
          url.searchParams.get("page") === "1"
            ? [
                {
                  id: 1,
                  reference: "dr_sale",
                  status: "success",
                  amount: 120_000,
                  fees: 1_800,
                  currency: "KES",
                  created_at: "2026-12-09T00:30:00.000Z",
                },
              ]
            : [],
        ),
      );
    if (url.pathname === "/balance")
      return Promise.resolve(envelope([{ currency: "KES", balance: 30_640 }]));
    return Promise.resolve(new Response("no", { status: 404 }));
  };
  return { fetchFn, asked };
}

type Finished = { job: PaystackJob; outcome: JobOutcome };

function deps(over: Partial<JobDeps> & { fetchFn: typeof fetch }): JobDeps & {
  settled: string[];
  failed: string[];
  recorded: SettlementRecord[];
  finished: Finished[];
  remembered: string[];
  woken: number[];
  banks: Json[];
  lines: string[];
} {
  const settled: string[] = [];
  const failed: string[] = [];
  const recorded: SettlementRecord[] = [];
  const finished: Finished[] = [];
  const remembered: string[] = [];
  const woken: number[] = [];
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
    startRun: () => Promise.resolve("run-1"),
    claimJobs: () => Promise.resolve([]),
    finishJob: (job, outcome) => {
      finished.push({ job, outcome });
      return Promise.resolve();
    },
    continueQueue: () => {
      woken.push(1);
      return Promise.resolve(true);
    },
    rememberNumber: (code, number) => {
      remembered.push(`${code}=${number}`);
      return Promise.resolve();
    },
    settlementsElsewhere: () => Promise.resolve([]),
    recordedSettlements: () => Promise.resolve([]),
    recordSettlement: (record) => {
      recorded.push(record);
      return Promise.resolve(null);
    },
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
    finished,
    remembered,
    woken,
    banks,
    lines,
  };
}

let nextMsg = 1;
/** A job as claim_paystack_jobs hands it out. */
function job(over: Partial<PaystackJob> = {}): PaystackJob {
  return {
    msgId: nextMsg++,
    runId: "run-1",
    unit: "payouts",
    schoolId: null,
    subaccount: null,
    subaccountNumber: null,
    from: null,
    to: null,
    ...over,
  };
}

/** Claims hand out `jobs` once, then nothing. */
function once(jobs: PaystackJob[]): JobDeps["claimJobs"] {
  let given = false;
  return () => {
    const batch = given ? [] : jobs;
    given = true;
    return Promise.resolve(batch);
  };
}

const school = (over: Partial<PaystackJob> = {}) =>
  job({ schoolId: "school-1", subaccount: "ACCT_school", ...over });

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
  "queue: DriveRush's payouts from 30 days back, each new one recorded with its sales, and the balance",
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
    const d = deps({ fetchFn, claimJobs: once([job()]) });
    const result = await queueRun(d);
    assertEquals(result, {
      task: "queue",
      jobs: 1,
      imported: 2,
      known: 0,
      retried: 0,
      problems: 0,
      more: false,
    });
    const settlement = asked.find((a) => a.startsWith("/settlement?"));
    const query = new URLSearchParams(settlement?.split("?")[1]);
    assertEquals(query.get("subaccount"), "none");
    assertEquals(
      query.get("from"),
      "2026-11-09T00:00:00.000Z",
      "30 days back: as far as the check looks for a sale's payout",
    );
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
    assertEquals(d.finished[0]?.outcome, { problems: [], balance_kes: 306.4 });
    assertEquals(d.woken, [], "nothing left: no next call");
  },
);

Deno.test(
  "queue: a payout already recorded as paid is not asked about again",
  async () => {
    const { fetchFn, asked } = paystack(
      {},
      { none: [{ id: 11, status: "success", total_amount: 50_000 }] },
    );
    const d = deps({
      fetchFn,
      claimJobs: once([job()]),
      recordedSettlements: (ids) => Promise.resolve(ids),
    });
    const result = await queueRun(d);
    assertEquals([result.imported, result.known], [0, 1]);
    assertEquals(d.recorded, []);
    assertEquals(asked.filter((a) => a.includes("/transactions")).length, 0);
  },
);

Deno.test(
  "queue: a school's payouts by its subaccount's number, asked once and kept",
  async () => {
    const { fetchFn, asked } = paystack(
      {},
      {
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
    const d = deps({ fetchFn, claimJobs: once([school()]) });
    const result = await queueRun(d);
    assertEquals(result.problems, 0);
    assertEquals(d.remembered, ["ACCT_school=2923397"]);
    const recorded = d.recorded[0];
    assertEquals(recorded?.subaccount, "ACCT_school");
    assertEquals(recorded?.amountKes, 63.5);
    assertEquals(recorded?.paymentRefs, ["dr_school_pass"]);
    assertEquals(
      asked.filter((a) => a.includes("settlement")).slice(1),
      ["/transaction?perPage=100&page=1&subaccount_settlement=21"],
      "a school's payout's sales are asked as Paystack's dashboard asks them",
    );
    assertEquals(
      d.finished[0]?.outcome,
      { problems: [] },
      "a school's job reads no balance",
    );
    assertEquals(
      asked.filter((a) => a.startsWith("/balance")),
      [],
    );
  },
);

Deno.test(
  "queue: a school's number already kept, Paystack is asked only for its payouts",
  async () => {
    const { fetchFn, asked } = paystack({}, { "2923397": [] });
    const d = deps({
      fetchFn,
      claimJobs: once([school({ subaccountNumber: "2923397" })]),
    });
    await queueRun(d);
    assertEquals(
      asked.filter((a) => a.startsWith("/subaccount")),
      [],
    );
    assertEquals(d.remembered, []);
  },
);

Deno.test(
  "queue: a list holding another payee's payouts is refused, none recorded",
  async () => {
    const own = [{ id: 11, status: "success", total_amount: 5_470 }];
    // Paystack drops a filter it does not know and answers the main list.
    const { fetchFn } = paystack({}, {}, {}, own);
    const d = deps({
      fetchFn,
      claimJobs: once([school({ subaccount: "ACCT_two" })]),
      settlementsElsewhere: (ids, schoolId) => {
        assertEquals(schoolId, "school-1");
        return Promise.resolve(ids);
      },
    });
    const result = await queueRun(d);
    assertEquals(result.problems, 1);
    assertEquals(d.recorded, []);
  },
);

Deno.test(
  "queue: Paystack's payments of a slice, asked an hour wider, handed back",
  async () => {
    const { fetchFn, asked } = paystack({});
    const d = deps({
      fetchFn,
      claimJobs: once([
        job({
          unit: "payments",
          from: "2026-12-08T18:00:00Z",
          to: "2026-12-09T00:00:00Z",
        }),
      ]),
    });
    await queueRun(d);
    const first = asked.find((a) => a.startsWith("/transaction?"));
    const query = new URLSearchParams(first?.split("?")[1]);
    assertEquals(query.get("from"), "2026-12-08T17:00:00.000Z");
    assertEquals(query.get("to"), "2026-12-09T01:00:00.000Z");
    const outcome = d.finished[0]?.outcome;
    assertEquals(
      outcome && "transactions" in outcome
        ? outcome.transactions?.map((t) => t.reference)
        : null,
      ["dr_sale"],
    );
  },
);

Deno.test(
  "queue: Paystack down is tried again later; a refusal is a problem",
  async () => {
    const { fetchFn } = paystack({});
    const d = deps({
      fetchFn: (input, init) =>
        String(input).includes("/transaction")
          ? Promise.resolve(new Response("down", { status: 502 }))
          : String(input).includes("ACCT_bad")
            ? Promise.resolve(new Response("no", { status: 400 }))
            : fetchFn(input, init),
      claimJobs: once([
        job({
          unit: "payments",
          from: "2026-12-08T18:00:00Z",
          to: "2026-12-09T00:00:00Z",
        }),
        school({ subaccount: "ACCT_bad" }),
      ]),
    });
    const result = await queueRun(d);
    assertEquals([result.retried, result.problems], [1, 1]);
    assertEquals(d.finished[0]?.outcome, { retry: true });
    const refused = d.finished[1]?.outcome;
    assertEquals(
      refused && "problems" in refused ? refused.problems.length : 0,
      1,
    );
  },
);

Deno.test("queue: one call does its share, then wakes the next", async () => {
  const { fetchFn } = paystack({}, { none: [] });
  const asks: number[] = [];
  const d = deps({
    fetchFn,
    claimJobs: (n) => {
      asks.push(n);
      return Promise.resolve(Array.from({ length: n }, () => job()));
    },
  });
  const result = await queueRun(d);
  assertEquals(result.jobs, QUEUE_JOBS);
  assertEquals(result.more, true);
  assertEquals(asks, [10, 10, 10, 10]);
  assertEquals(d.woken.length, 1);
});

Deno.test(
  "queue: an answer the database would not take is said, and the rest go on",
  async () => {
    const { fetchFn } = paystack({}, { none: [] });
    const d = deps({
      fetchFn,
      claimJobs: once([job(), job()]),
      finishJob: () => Promise.reject(new Error("db down")),
    });
    const result = await queueRun(d);
    assertEquals(result.jobs, 2);
    assertEquals(d.lines.filter((l) => l.includes("db down")).length, 2);
  },
);

Deno.test("check: a check started now and worked through here", async () => {
  const { fetchFn } = paystack({}, { none: [] });
  let started = 0;
  const d = deps({
    fetchFn,
    startRun: () => {
      started += 1;
      return Promise.resolve("run-1");
    },
    claimJobs: once([job()]),
  });
  const result = await checkRun(d);
  assertEquals(started, 1);
  assertEquals(result.task, "check");
  assertEquals(result.started, true);
  assertEquals(result.jobs, 1);
});

Deno.test(
  "daily: Paystack's Kenyan banks replace the forms' list, mobile money left out",
  async () => {
    const { fetchFn } = paystack({});
    const d = deps({ fetchFn });
    const result = await dailyRun(d);
    assertEquals(result, { task: "daily", banks: 2, problems: 0 });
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
    const result = await dailyRun(d);
    assertEquals(result, { task: "daily", banks: 0, problems: 1 });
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
