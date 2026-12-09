import { assertEquals } from "@std/assert";

import {
  JobsResult,
  type JobsRequest,
  Refusal,
} from "../_shared/contracts/payments.ts";
import { type Deps, handle, routeOf } from "./handler.ts";

const SECRET = "a-long-enough-jobs-secret";

function fakes() {
  const asked: JobsRequest[] = [];
  const deps: Deps = {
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
            }
          : { task: "daily", imported: 0, known: 0, problems: 0 },
      );
    },
  };
  return { deps, asked };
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
  for (const body of ["", "nope", '{"task":"drop"}', '{"task":"daily","x":1}'])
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
