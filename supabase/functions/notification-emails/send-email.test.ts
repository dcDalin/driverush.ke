import { assertEquals, assertMatch } from "@std/assert";

import { batchKey, type Email, sendEmailBatch } from "../_shared/send-email.ts";

const RESEND = {
  RESEND_API_KEY: "re_test_key",
  EMAIL_FROM: "DriveRush <hi@driverush.ke>",
};

const mail = (to: string, extra: Partial<Email> = {}): Email => ({
  to,
  subject: "Your streak dies tonight",
  text: "One drive.",
  html: "<p>One drive.</p>",
  tags: [{ name: "kind", value: "streak_at_risk" }],
  headers: { "List-Unsubscribe": "<https://driverush.ke/stop>" },
  ...extra,
});

function answering(status: number, body: unknown = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  }) as typeof fetch;
  return { calls, fetchFn };
}

Deno.test("a batch is one call to Resend's batch, under its key", async () => {
  const { calls, fetchFn } = answering(200, {
    data: [{ id: "a" }, { id: "b" }],
  });
  const status = await sendEmailBatch([mail("a@x.test"), mail("b@x.test")], {
    source: RESEND,
    idempotencyKey: "notifications/2026-12-12/abc",
    fetchFn,
  });
  assertEquals(status, "sent");
  assertEquals(calls.length, 1);
  assertEquals(calls[0]!.url, "https://api.resend.com/emails/batch");
  const headers = calls[0]!.init.headers as Record<string, string>;
  assertEquals(headers["Idempotency-Key"], "notifications/2026-12-12/abc");
  const body = JSON.parse(String(calls[0]!.init.body)) as Record<
    string,
    unknown
  >[];
  assertEquals(body.length, 2);
  assertEquals(body[0]!.to, ["a@x.test"]);
  assertEquals(body[0]!.from, "DriveRush <hi@driverush.ke>");
  assertEquals(body[0]!.tags, [{ name: "kind", value: "streak_at_risk" }]);
});

Deno.test("says what to do with each answer", async () => {
  const send = (status: number, body: unknown = {}) =>
    sendEmailBatch([mail("a@x.test")], {
      source: RESEND,
      idempotencyKey: "k",
      fetchFn: answering(status, body).fetchFn,
    });
  assertEquals(await send(429), "retry");
  assertEquals(await send(503), "retry");
  assertEquals(await send(422), "rejected");
  assertEquals(
    await send(409, { name: "concurrent_idempotent_requests" }),
    "retry",
  );
  assertEquals(await send(409, { name: "invalid_idempotent_request" }), "sent");
});

Deno.test("leaves to one-by-one what a batch cannot carry", async () => {
  const { calls, fetchFn } = answering(200);
  const pdf = mail("a@x.test", {
    attachments: [
      {
        filename: "a.pdf",
        contentBase64: "AA==",
        contentType: "application/pdf",
      },
    ],
  });
  assertEquals(
    await sendEmailBatch([pdf], {
      source: RESEND,
      idempotencyKey: "k",
      fetchFn,
    }),
    "rejected",
  );
  assertEquals(
    await sendEmailBatch([mail("a@x.test")], {
      source: { MAILPIT_URL: "http://127.0.0.1:54724" },
      idempotencyKey: "k",
      fetchFn,
    }),
    "unavailable",
  );
  assertEquals(calls.length, 0);
});

Deno.test("a batch's key does not depend on the order of its ids", async () => {
  const one = await batchKey("notifications", ["b", "a"], "2026-12-12");
  assertEquals(one, await batchKey("notifications", ["a", "b"], "2026-12-12"));
  assertMatch(one, /^notifications\/2026-12-12\/[0-9a-f]{64}$/);
});
