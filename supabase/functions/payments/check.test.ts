/**
 * The check against Paystack (owner, 2026-12-15): what is read from
 * Paystack, how, and what is handed to record_paystack_check when Paystack
 * answers, answers in part or not at all. What the database makes of it is
 * supabase/tests/database/paystack_check.test.sql.
 */
import { assertEquals, assertRejects } from "@std/assert";

import {
  fetchBalance,
  listTransactions,
  settlementReferences,
} from "../_shared/paystack/client.ts";
import {
  CHECK_GRACE_MS,
  CHECK_MARGIN_MS,
  checkPaystack,
  checkRun,
  dailyRun,
  type JobDeps,
  type PaystackCheck,
} from "./jobs.ts";

const BASE = "http://127.0.0.1:5999";
const NOW = Date.parse("2026-12-15T09:00:00Z");
const ok = (data: unknown) =>
  Promise.resolve(Response.json({ status: true, message: "ok", data }));
const down = () => Promise.resolve(new Response("down", { status: 502 }));

type Route = (url: URL) => Promise<Response> | null;

/** A stand-in Paystack from a list of routes; anything else is a 404. */
function paystack(...routes: Route[]) {
  const asked: URL[] = [];
  const fetchFn: typeof fetch = (input) => {
    const url = new URL(String(input));
    asked.push(url);
    for (const route of routes) {
      const answer = route(url);
      if (answer) return answer;
    }
    return Promise.resolve(new Response("no", { status: 404 }));
  };
  return {
    fetchFn,
    asked,
    config: { secretKey: "sk_test_x", base: BASE, fetch: fetchFn },
  };
}

/** A Paystack payment row as its list answers it (subunits). */
const tx = (reference: string | null, over: Record<string, unknown> = {}) => ({
  id: 1,
  reference,
  status: "success",
  amount: 1_000,
  fees: 15,
  currency: "KES",
  created_at: "2026-12-14T10:00:00.000Z",
  ...over,
});

/** `count` payments, paged the way Paystack pages them. */
function transactions(count: number): Route {
  return (url) => {
    if (url.pathname !== "/transaction") return null;
    const perPage = Number(url.searchParams.get("perPage"));
    const page = Number(url.searchParams.get("page"));
    const start = (page - 1) * perPage;
    const end = Math.min(count, start + perPage);
    return ok(
      Array.from({ length: Math.max(0, end - start) }, (_, i) =>
        tx(`dr_${start + i}`),
      ),
    );
  };
}

const balance =
  (rows: unknown[]): Route =>
  (url) =>
    url.pathname === "/balance" ? ok(rows) : null;
const banks: Route = (url) => (url.pathname === "/bank" ? ok([]) : null);
const noPayouts: Route = (url) =>
  url.pathname === "/settlement" ? ok([]) : null;

function deps(
  fetchFn: typeof fetch,
  over: Partial<JobDeps> = {},
): JobDeps & { checks: PaystackCheck[]; lines: string[] } {
  const checks: PaystackCheck[] = [];
  const lines: string[] = [];
  return {
    paystack: { secretKey: "sk_test_x", base: BASE, fetch: fetchFn },
    claimChecks: () => Promise.resolve([]),
    settle: () => Promise.resolve(null),
    fail: () => Promise.resolve(),
    payoutAccounts: () => Promise.resolve([]),
    recordedSettlements: () => Promise.resolve([]),
    recordSettlement: () => Promise.resolve(null),
    recordCheck: (check) => {
      checks.push(check);
      return Promise.resolve(null);
    },
    replaceBanks: () => Promise.resolve(0),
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
    now: () => NOW,
    log: (line) => lines.push(line),
    ...over,
    checks,
    lines,
  };
}

// ── Reading Paystack ────────────────────────────────────────────────────

Deno.test("payments: every page is read, in shillings, our words", async () => {
  const p = paystack(transactions(230));
  const rows = await listTransactions(p.config, {
    from: "2026-12-08T08:00:00.000Z",
    to: "2026-12-15T09:00:00.000Z",
  });
  assertEquals(rows.length, 230, "three pages of 100, the last short");
  assertEquals(
    p.asked.map((u) => u.searchParams.get("page")),
    ["1", "2", "3"],
  );
  assertEquals(
    p.asked[0]?.searchParams.get("from"),
    "2026-12-08T08:00:00.000Z",
  );
  assertEquals(rows[0], {
    reference: "dr_0",
    status: "success",
    amount_kes: 10,
    fees_kes: 0.15,
    currency: "KES",
    created_at: "2026-12-14T10:00:00.000Z",
  });
});

Deno.test("payments: a full last page asks once more, then stops", async () => {
  const p = paystack(transactions(200));
  assertEquals(
    (await listTransactions(p.config, { from: "a", to: "b" })).length,
    200,
  );
  assertEquals(p.asked.length, 3, "the third page is empty");
});

Deno.test(
  "payments: a row with no reference is left out; status and currency normalised; no fee is null",
  async () => {
    const p = paystack((url) =>
      url.pathname === "/transaction"
        ? ok([
            tx(null),
            tx("dr_a", { status: "REVERSED", currency: "kes", fees: null }),
            tx("dr_b", {
              created_at: undefined,
              createdAt: "2026-12-14T11:00:00.000Z",
            }),
          ])
        : null,
    );
    const rows = await listTransactions(p.config, { from: "a", to: "b" });
    assertEquals(
      rows.map((r) => r.reference),
      ["dr_a", "dr_b"],
    );
    assertEquals(rows[0]?.status, "reversed");
    assertEquals(rows[0]?.currency, "KES");
    assertEquals(rows[0]?.fees_kes, null);
    assertEquals(rows[1]?.created_at, "2026-12-14T11:00:00.000Z");
  },
);

Deno.test(
  "payments: more than the guard is refused, never answered in part",
  async () => {
    const p = paystack(transactions(6_000));
    await assertRejects(
      () => listTransactions(p.config, { from: "a", to: "b" }),
      Error,
      "more than 5000 payments",
    );
  },
);

Deno.test("payout's sales: every page, not just the first", async () => {
  // A busy payout: 150 sales. Only the first 100 used to be read, so the
  // rest looked unpaid out and the payout looked short.
  const p = paystack((url) => {
    const m = url.pathname.match(/^\/settlement\/(.+)\/transactions$/);
    if (!m) return null;
    const page = Number(url.searchParams.get("page"));
    const size = page === 1 ? 100 : page === 2 ? 50 : 0;
    return ok(
      Array.from({ length: size }, (_, i) => ({
        reference: `dr_${(page - 1) * 100 + i}`,
      })).concat(page === 1 ? [] : [{ reference: "someone_else" }]),
    );
  });
  const refs = await settlementReferences(p.config, "77");
  assertEquals(refs.length, 150, "ours only, from both pages");
  assertEquals(refs.at(-1), "dr_149");
});

Deno.test("balance: the KES one, in shillings; none is null", async () => {
  const p = paystack(
    balance([
      { currency: "USD", balance: 500 },
      { currency: "KES", balance: 41_475 },
    ]),
  );
  assertEquals(await fetchBalance(p.config), 414.75);
  const none = paystack(balance([{ currency: "USD", balance: 500 }]));
  assertEquals(await fetchBalance(none.config), null);
});

// ── The check ───────────────────────────────────────────────────────────

Deno.test(
  "check: the last week up to three hours ago, Paystack asked an hour wider",
  async () => {
    const p = paystack(
      transactions(2),
      balance([{ currency: "KES", balance: 100 }]),
    );
    const d = deps(p.fetchFn);
    assertEquals(await checkPaystack(d, []), true);
    const check = d.checks[0];
    assertEquals(check?.from, new Date(NOW - 7 * 864e5).toISOString());
    assertEquals(check?.to, new Date(NOW - CHECK_GRACE_MS).toISOString());
    assertEquals(check?.transactions?.length, 2);
    assertEquals(check?.balanceKes, 1);
    const asked = p.asked.find((u) => u.pathname === "/transaction");
    assertEquals(
      asked?.searchParams.get("from"),
      new Date(NOW - 7 * 864e5 - CHECK_MARGIN_MS).toISOString(),
    );
    assertEquals(asked?.searchParams.get("to"), new Date(NOW).toISOString());
  },
);

Deno.test(
  "check: Paystack's payments down, the rest is still checked and recorded",
  async () => {
    const p = paystack(
      (url) => (url.pathname === "/transaction" ? down() : null),
      balance([{ currency: "KES", balance: 100 }]),
    );
    const d = deps(p.fetchFn);
    assertEquals(await checkPaystack(d, []), true);
    assertEquals(d.checks[0]?.transactions, null, "null: not read, not empty");
    assertEquals(d.checks[0]?.balanceKes, 1);
    assertEquals(
      d.lines.some((l) => l.startsWith("[check] payments:")),
      true,
    );
  },
);

Deno.test("check: no balance answered is null, the check goes on", async () => {
  const p = paystack(transactions(1), (url) =>
    url.pathname === "/balance" ? down() : null,
  );
  const d = deps(p.fetchFn);
  assertEquals(await checkPaystack(d, []), true);
  assertEquals(d.checks[0]?.balanceKes, null);
  assertEquals(d.checks[0]?.transactions?.length, 1);
});

Deno.test(
  "check: the database refusing it is said, not swallowed",
  async () => {
    const p = paystack(transactions(0), balance([]));
    const d = deps(p.fetchFn, {
      recordCheck: () => Promise.resolve("bad_window"),
    });
    assertEquals(await checkPaystack(d, []), false);
    assertEquals(d.lines.includes("[check] not recorded: bad_window"), true);
  },
);

Deno.test(
  "daily: the import's problems reach the check (the bug: a school's payouts not read)",
  async () => {
    // A school whose subaccount Paystack cannot find: its payouts cannot
    // be read, which the check must say rather than stay quiet.
    const p = paystack(noPayouts, banks, transactions(0), balance([]));
    const d = deps(p.fetchFn, {
      payoutAccounts: () => Promise.resolve(["ACCT_missing"]),
    });
    const result = await dailyRun(d);
    assertEquals(result.task, "daily");
    assertEquals(result.problems, 1);
    assertEquals(result.checked, true);
    assertEquals(d.checks[0]?.problems.length, 1);
    assertEquals(
      d.checks[0]?.problems[0]?.startsWith("[payouts] ACCT_missing"),
      true,
    );
    assertEquals(
      p.asked.some((u) => u.pathname === "/bank"),
      true,
      "the daily run still refreshes the banks",
    );
  },
);

Deno.test("check now: the payouts and the check, no banks", async () => {
  const p = paystack(noPayouts, transactions(0), balance([]));
  const d = deps(p.fetchFn);
  const result = await checkRun(d);
  assertEquals(result, {
    task: "check",
    imported: 0,
    known: 0,
    problems: 0,
    banks: 0,
    checked: true,
  });
  assertEquals(
    p.asked.some((u) => u.pathname === "/bank"),
    false,
  );
  assertEquals(d.checks.length, 1);
  assertEquals(d.checks[0]?.problems, [], "a clean import hands no problems");
});
