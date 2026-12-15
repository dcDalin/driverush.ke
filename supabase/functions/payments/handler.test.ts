import { assertEquals } from "@std/assert";

import {
  ChangeResult,
  CheckoutResult,
  type ConfirmRequest,
  ConfirmResult,
  JobsResult,
  type JobsRequest,
  Refusal,
} from "../_shared/contracts/payments.ts";
import { type Deps, handle, routeOf } from "./handler.ts";

const SECRET = "a-long-enough-jobs-secret";

function fakes() {
  const asked: JobsRequest[] = [];
  const hooks: string[] = [];
  const confirms: Array<{ token: string; request: ConfirmRequest }> = [];
  const changes: Array<{ token: string; route: string; body: unknown }> = [];
  const record = (token: string, route: string, body: unknown) => {
    changes.push({ token, route, body });
    return Promise.resolve({ ok: true as const });
  };
  const deps: Deps = {
    caller: (token) =>
      Promise.resolve(
        token === "forged" ? null : { userId: "u1", role: "user" },
      ),
    changes: (token) => ({
      checkout: (body) => {
        changes.push({ token, route: "checkout", body });
        return Promise.resolve({
          ok: true,
          url: "https://checkout.paystack.com/x",
          reference: "dr_x1",
        });
      },
      requestBank: (body) => record(token, "bank-request", body),
      setBank: (body) => record(token, "bank-set", body),
      reviewBank: (body) => record(token, "bank-review", body),
      bankStatus: (body) => {
        changes.push({ token, route: "bank-status", body });
        return Promise.resolve({
          ok: true as const,
          bankName: "Equity Bank",
          accountLast4: "4321",
          accountName: null,
          isVerified: false,
          active: true,
          splitPercent: 40,
        });
      },
      syncSplit: (body) => record(token, "split-sync", body),
      refund: (body) => record(token, "refund", body),
    }),
    webhook: (raw) => {
      hooks.push(raw);
      return Promise.resolve(200);
    },
    confirm: (token, request) => {
      confirms.push({ token, request });
      if (token === "refused") return Promise.resolve("unauthorised");
      if (request.reference === "dr_not_mine") {
        return Promise.resolve("not_found");
      }
      return Promise.resolve({ outcome: "paid" });
    },
    jobsSecret: SECRET,
    jobs: (job) => {
      asked.push(job);
      return Promise.resolve(
        job.task === "reconcile"
          ? {
              task: "reconcile",
              checked: 1,
              paid: 1,
              failed: 0,
              waiting: 0,
              problems: 0,
              subaccounts: { checked: 0, fixed: 0, failed: 0, found: 0 },
            }
          : {
              task: "daily",
              imported: 0,
              known: 0,
              problems: 0,
              banks: 0,
            },
      );
    },
  };
  return { deps, asked, hooks, confirms, changes };
}

const post = (body: string, secret = SECRET, path = "/payments/jobs") =>
  new Request(`http://x${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
    body,
  });

Deno.test("routes by the path after the function's name", () => {
  assertEquals(routeOf("http://x/payments/jobs"), "jobs");
  assertEquals(routeOf("http://x/functions/v1/payments/jobs/"), "jobs");
  assertEquals(routeOf("http://x/payments"), "");
  assertEquals(routeOf("http://x/other/jobs"), null);
});

Deno.test("an unknown route is a 404", async () => {
  const { deps, asked } = fakes();
  const res = await handle(post("{}", SECRET, "/payments/nothing"), deps);
  assertEquals(res.status, 404);
  assertEquals(Refusal.parse(await res.json()).error, "not_found");
  assertEquals(asked.length, 0);
});

Deno.test("jobs: only a POST", async () => {
  const { deps } = fakes();
  const res = await handle(
    new Request("http://x/payments/jobs", { method: "GET" }),
    deps,
  );
  assertEquals(res.status, 405);
});

Deno.test(
  "jobs: refuses a wrong or missing secret, and runs nothing",
  async () => {
    const { deps, asked } = fakes();
    assertEquals(
      (await handle(post('{"task":"daily"}', "wrong"), deps)).status,
      401,
    );
    const bare = new Request("http://x/payments/jobs", {
      method: "POST",
      body: '{"task":"daily"}',
    });
    assertEquals((await handle(bare, deps)).status, 401);
    assertEquals(asked.length, 0);
  },
);

Deno.test("jobs: refuses a body that is not one task", async () => {
  const { deps, asked } = fakes();
  for (const body of [
    "",
    "nope",
    '{"task":"drop"}',
    '{"task":"payouts"}',
    '{"task":"daily","x":1}',
  ])
    assertEquals((await handle(post(body), deps)).status, 400, body);
  assertEquals(asked.length, 0);
});

Deno.test("jobs: runs the task asked for and answers its result", async () => {
  const { deps, asked } = fakes();
  const res = await handle(post('{"task":"reconcile"}'), deps);
  assertEquals(res.status, 200);
  const body = JobsResult.parse(await res.json());
  assertEquals(body.task, "reconcile");
  assertEquals(asked, [{ task: "reconcile" }]);
});

Deno.test(
  "webhook: hands the raw body over and answers its status",
  async () => {
    const { deps, hooks } = fakes();
    const res = await handle(
      new Request("http://x/payments/webhook", {
        method: "POST",
        body: "{raw}",
      }),
      deps,
    );
    assertEquals(res.status, 200);
    assertEquals(await res.text(), "");
    assertEquals(hooks, ["{raw}"]);
    const get = await handle(new Request("http://x/payments/webhook"), deps);
    assertEquals(get.status, 405);
  },
);

const confirmPost = (body: string, token?: string) =>
  new Request("http://x/payments/confirm", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  });

Deno.test(
  "confirm: the learner's payment, asked with their session",
  async () => {
    const { deps, confirms } = fakes();
    const res = await handle(
      confirmPost('{"reference":"dr_mine1"}', "jwt"),
      deps,
    );
    assertEquals(res.status, 200);
    assertEquals(ConfirmResult.parse(await res.json()), { outcome: "paid" });
    assertEquals(confirms, [
      { token: "jwt", request: { reference: "dr_mine1" } },
    ]);
  },
);

Deno.test("confirm: no session, a refused one, or not theirs", async () => {
  const { deps } = fakes();
  const none = await handle(confirmPost('{"reference":"dr_a1"}'), deps);
  assertEquals(none.status, 401);
  const refused = await handle(
    confirmPost('{"reference":"dr_a1"}', "refused"),
    deps,
  );
  assertEquals(refused.status, 401);
  const other = await handle(
    confirmPost('{"reference":"dr_not_mine"}', "jwt"),
    deps,
  );
  assertEquals(other.status, 404);
});

Deno.test("confirm: only one of our references", async () => {
  const { deps, confirms } = fakes();
  for (const body of [
    '{"reference":"T123"}',
    '{"reference":"dr_a;b"}',
    "{}",
    '{"reference":"dr_a","x":1}',
  ]) {
    const res = await handle(confirmPost(body, "jwt"), deps);
    assertEquals(res.status, 400, body);
  }
  assertEquals(confirms, []);
});

const change = (route: string, body: unknown, token?: string) =>
  new Request(`http://x/payments/${route}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });

const SCHOOL = "8c1f2a34-5b6c-4d7e-8f90-a1b2c3d4e5f6";
const BANK = {
  schoolId: SCHOOL,
  bankCode: "68",
  accountNumber: "0123456789",
  accountName: "Heltz Driving School",
};

Deno.test("changes: each runs as the session that asked", async () => {
  const { deps, changes } = fakes();
  const checkout = await handle(
    change(
      "checkout",
      { plan: "learner_pass", origin: "https://driverush.ke" },
      "jwt",
    ),
    deps,
  );
  assertEquals(checkout.status, 200);
  assertEquals(CheckoutResult.parse(await checkout.json()).ok, true);
  for (const [route, body] of [
    ["bank-request", BANK],
    ["bank-set", { ...BANK, code: "HELTZ" }],
    ["bank-review", { schoolId: SCHOOL, approve: true, note: null }],
    ["split-sync", { schoolId: SCHOOL }],
    ["refund", { paymentId: SCHOOL }],
  ] as const) {
    const res = await handle(change(route, body, "jwt"), deps);
    assertEquals(res.status, 200, route);
    assertEquals(ChangeResult.parse(await res.json()), { ok: true });
  }
  assertEquals(
    changes.map((c) => `${c.token} ${c.route}`),
    [
      "jwt checkout",
      "jwt bank-request",
      "jwt bank-set",
      "jwt bank-review",
      "jwt split-sync",
      "jwt refund",
    ],
  );
});

Deno.test(
  "changes: no session or a forged one is a 401, and nothing runs",
  async () => {
    const { deps, changes } = fakes();
    assertEquals(
      (await handle(change("refund", { paymentId: SCHOOL }), deps)).status,
      401,
    );
    assertEquals(
      (await handle(change("refund", { paymentId: SCHOOL }, "forged"), deps))
        .status,
      401,
    );
    assertEquals(changes, []);
  },
);

Deno.test("changes: a body that is not the route's is a 400", async () => {
  const { deps, changes } = fakes();
  for (const [route, body] of [
    ["checkout", { plan: "free_month", origin: "https://driverush.ke" }],
    ["checkout", { plan: "learner_pass" }],
    ["bank-request", { ...BANK, accountNumber: "12ab" }],
    ["bank-set", BANK],
    ["bank-review", { schoolId: SCHOOL, approve: "yes", note: null }],
    ["split-sync", { schoolId: "not-a-school" }],
    ["refund", { paymentId: "1; drop" }],
    ["refund", { paymentId: SCHOOL, extra: 1 }],
  ] as const) {
    const res = await handle(change(route, body, "jwt"), deps);
    assertEquals(res.status, 400, `${route} ${JSON.stringify(body)}`);
  }
  assertEquals(changes, []);
  const get = await handle(new Request("http://x/payments/refund"), deps);
  assertEquals(get.status, 405);
});
