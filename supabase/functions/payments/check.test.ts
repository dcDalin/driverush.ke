/**
 * What the check against Paystack reads from it (owner, 2026-12-15): its
 * payments, a payout's sales and its balance, every page, in shillings.
 * How the hourly jobs use them is jobs.test.ts; what the database makes of
 * them is supabase/tests/database/paystack_check.test.sql and
 * paystack_runs.test.sql.
 */
import { assertEquals, assertRejects } from "@std/assert";

import {
  fetchBalance,
  listTransactions,
  settlementReferences,
} from "../_shared/paystack/client.ts";

const BASE = "http://127.0.0.1:5999";
const ok = (data: unknown) =>
  Promise.resolve(Response.json({ status: true, message: "ok", data }));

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
  const refs = await settlementReferences(p.config, "77", { school: false });
  assertEquals(refs.length, 150, "ours only, from both pages");
  assertEquals(refs.at(-1), "dr_149");
});

Deno.test(
  "a school's payout's sales: by subaccount_settlement, paid ones, every page",
  async () => {
    // Asked at /settlement/:id/transactions, a subaccount's payout lists
    // nothing: the Gonasi school's 12901328 said it paid no sales.
    const asked: string[] = [];
    const p = paystack((url) => {
      if (url.pathname !== "/transaction") return null;
      asked.push(url.search);
      if (url.searchParams.get("subaccount_settlement") !== "12901328")
        return ok([]);
      const page = Number(url.searchParams.get("page"));
      const size = page === 1 ? 100 : 1;
      return ok(
        Array.from({ length: size }, (_, i) => ({
          reference: `dr_${(page - 1) * 100 + i}`,
          status: "success",
        })).concat(
          page === 1 ? [] : [{ reference: "dr_failed", status: "failed" }],
        ),
      );
    });
    const refs = await settlementReferences(p.config, "12901328", {
      school: true,
    });
    assertEquals(refs.length, 101, "paid ones only, from both pages");
    assertEquals(asked.length, 2);
  },
);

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
