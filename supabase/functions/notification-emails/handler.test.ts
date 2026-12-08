import { assertEquals, assertStringIncludes } from "@std/assert";

import { readStopToken } from "../_shared/email-token.ts";
import type { Email } from "../_shared/send-email.ts";
import { type Claimed, type Deps, handle } from "./handler.ts";

const SECRET = "a-long-enough-bearer-secret";
const TOKEN_SECRET = "a-token-secret-that-is-long-enough-1234";

const row: Claimed = {
  msg_id: 7,
  notification_id: "11111111-1111-1111-1111-111111111111",
  recipient_id: "3f8d7ce4-4f15-41de-b225-38f4071af31b",
  email: "owner@heltz.test",
  name: "Heltz Owner",
  kind: "learner_joined",
  school_name: "Heltz Driving Academy",
  params: { student: "Amina", branch: "Westlands" },
  path: "/school/abc/students/def",
};

function fakes(over: Partial<Deps> = {}) {
  const sent: Email[] = [];
  const acks: [number, string, string][] = [];
  const deps: Deps = {
    secret: SECRET,
    tokenSecret: TOKEN_SECRET,
    siteUrl: "https://driverush.ke",
    claim: () => Promise.resolve([row]),
    ack: (msgId, id, state) => {
      acks.push([msgId, id, state]);
      return Promise.resolve();
    },
    send: (email) => {
      sent.push(email);
      return Promise.resolve({ sent: true, via: "mailpit" });
    },
    pauseMs: 0,
    ...over,
  };
  return { deps, sent, acks };
}

const post = (body = "", secret = SECRET) =>
  new Request("http://x/notification-emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
    body,
  });

Deno.test("refuses anything but a POST", async () => {
  const { deps } = fakes();
  const res = await handle(new Request("http://x", { method: "GET" }), deps);
  assertEquals(res.status, 405);
});

Deno.test("refuses a wrong or missing secret, and sends nothing", async () => {
  const { deps, sent } = fakes();
  assertEquals((await handle(post("", "wrong"), deps)).status, 401);
  assertEquals(
    (await handle(new Request("http://x", { method: "POST" }), deps)).status,
    401,
  );
  assertEquals(sent.length, 0);
});

Deno.test("refuses a body that is not the one it knows", async () => {
  const { deps } = fakes();
  assertEquals((await handle(post("{"), deps)).status, 400);
  assertEquals((await handle(post('{"batch": 1000}'), deps)).status, 400);
  assertEquals((await handle(post('{"drop": true}'), deps)).status, 400);
});

Deno.test(
  "sends each claimed email with the bell's words and a working stop link",
  async () => {
    const { deps, sent, acks } = fakes();
    const res = await handle(post('{"batch": 10}'), deps);
    assertEquals(res.status, 200);
    assertEquals(await res.json(), { claimed: 1, sent: 1, retry: 0 });
    const [mail] = sent;
    assertEquals(mail?.to, "owner@heltz.test");
    assertEquals(mail?.subject, "Amina joined");
    assertStringIncludes(
      mail?.html ?? "",
      "https://driverush.ke/school/abc/students/def",
    );
    const stop = /\/account\/notifications\/stop\?t=([^"\s&]+)/.exec(
      mail?.text ?? "",
    )?.[1];
    const claim = await readStopToken(
      decodeURIComponent(stop ?? ""),
      TOKEN_SECRET,
    );
    assertEquals(claim?.user, row.recipient_id);
    assertEquals(claim?.kind, "learner_joined");
    assertStringIncludes(
      mail?.headers?.["List-Unsubscribe"] ?? "",
      "/account/notifications/stop?t=",
    );
    assertEquals(
      mail?.headers?.["List-Unsubscribe-Post"],
      "List-Unsubscribe=One-Click",
    );
    assertEquals(acks, [[7, row.notification_id, "sent"]]);
  },
);

Deno.test("leaves an email it could not send for another try", async () => {
  const { deps, acks } = fakes({
    send: () => Promise.resolve({ sent: false, via: "resend" }),
  });
  const res = await handle(post(), deps);
  assertEquals(await res.json(), { claimed: 1, sent: 0, retry: 1 });
  assertEquals(acks, [[7, row.notification_id, "retry"]]);
});

Deno.test("never writes HTML from a param", async () => {
  const { deps, sent } = fakes({
    claim: () =>
      Promise.resolve([
        { ...row, params: { student: "<script>alert(1)</script>" } },
      ]),
  });
  await handle(post(), deps);
  assertEquals((sent[0]?.html ?? "").includes("<script>"), false);
});

Deno.test("keys each send on its notification and tags its kind", async () => {
  const { deps, sent } = fakes();
  await handle(post(), deps);
  assertEquals(
    sent[0]?.idempotencyKey,
    "notification/11111111-1111-1111-1111-111111111111",
  );
  assertEquals(sent[0]?.tags, [{ name: "kind", value: "learner_joined" }]);
  assertEquals(sent[0]?.replyTo, undefined);
});

Deno.test(
  "sends a follow-up in the welcome look, a reply to a person",
  async () => {
    const followUp: Claimed = {
      ...row,
      name: "Wanjiku Kamau",
      kind: "free_road_done",
      school_name: null,
      params: { count: 22, price: 10, list: 1200, code: "K7MQ3XRA" },
      path: "/pass",
    };
    const { deps, sent } = fakes({ claim: () => Promise.resolve([followUp]) });
    await handle(post(), deps);
    const mail = sent[0]!;
    assertEquals(mail.subject, "Wanjiku, you've finished the free levels!");
    assertStringIncludes(mail.text, "KES 10");
    assertStringIncludes(mail.text, "Was KES 1,200");
    assertStringIncludes(mail.text, "https://driverush.ke/i/K7MQ3XRA");
    assertStringIncludes(mail.text, "Stop these emails.");
    assertStringIncludes(mail.html, 'href="https://driverush.ke/pass"');
    assertEquals(typeof mail.replyTo, "string");
    assertEquals(mail.tags, [{ name: "kind", value: "free_road_done" }]);
  },
);

Deno.test("paces its sends under the provider's rate limit", async () => {
  const { deps } = fakes({
    claim: () =>
      Promise.resolve([row, { ...row, msg_id: 8 }, { ...row, msg_id: 9 }]),
    pauseMs: 40,
  });
  const start = Date.now();
  await handle(post(), deps);
  // Two pauses between three sends.
  assertEquals(Date.now() - start >= 80, true);
});
