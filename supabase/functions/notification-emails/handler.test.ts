import { assertEquals, assertMatch, assertStringIncludes } from "@std/assert";

import { readStopToken, readUnsubscribeToken } from "../_shared/email-token.ts";
import type { BatchStatus, Email } from "../_shared/send-email.ts";
import type { PushMessage, PushTarget } from "./send-push.ts";
import {
  type Claimed,
  type ClaimedOutbound,
  type Deps,
  handle,
  type PushAck,
  pushAck,
  pushUrl,
} from "./handler.ts";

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

const invite: ClaimedOutbound = {
  msg_id: 9,
  email_id: "5b1f0c3e-2d4a-4c8e-9f7a-1e2d3c4b5a69",
  kind: "student_invite",
  to_email: "wanjiru@learner.test",
  params: {
    school: "Heltz Driving Academy",
    branch: "Westlands",
    linkId: "8c2e1d4f-3b5a-4d9e-8a7b-2f3e4d5c6b7a",
  },
};

function fakes(over: Partial<Deps> = {}) {
  const sent: Email[] = [];
  const acks: [number, string, string][] = [];
  const outboundAcks: [number, string, string][] = [];
  const pushAcks: [number, string, PushAck][] = [];
  const deps: Deps = {
    secret: SECRET,
    tokenSecret: TOKEN_SECRET,
    siteUrl: "https://driverush.ke",
    claim: () => Promise.resolve([row]),
    ack: (msgId, id, state) => {
      acks.push([msgId, id, state]);
      return Promise.resolve();
    },
    ackPush: (msgId, id, ack) => {
      pushAcks.push([msgId, id, ack]);
      return Promise.resolve();
    },
    claimOutbound: () => Promise.resolve([]),
    ackOutbound: (msgId, id, state) => {
      outboundAcks.push([msgId, id, state]);
      return Promise.resolve();
    },
    send: (email) => {
      sent.push(email);
      return Promise.resolve({ sent: true, via: "mailpit" });
    },
    pauseMs: 0,
    ...over,
  };
  return { deps, sent, acks, outboundAcks, pushAcks };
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
    assertEquals(await res.json(), {
      claimed: 1,
      sent: 1,
      pushed: 0,
      retry: 0,
    });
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
    // Every email's clear way out (owner, 2026-12-21): all of them, by the
    // button under the card and by the mail app's own Unsubscribe.
    const all = /\/account\/notifications\/unsubscribe\?t=([^"\s&]+)/.exec(
      mail?.text ?? "",
    )?.[1];
    const allClaim = await readUnsubscribeToken(
      decodeURIComponent(all ?? ""),
      TOKEN_SECRET,
    );
    assertEquals(allClaim?.user, row.recipient_id);
    assertStringIncludes(mail?.html ?? "", "Unsubscribe from all emails");
    assertStringIncludes(
      mail?.headers?.["List-Unsubscribe"] ?? "",
      "/account/notifications/unsubscribe?t=",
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
  assertEquals(await res.json(), { claimed: 1, sent: 0, pushed: 0, retry: 1 });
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
    assertStringIncludes(mail.text, "Unsubscribe from all emails: ");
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

Deno.test("sends DriveRush's own emails the database queued", async () => {
  const { deps, sent, outboundAcks } = fakes({
    claim: () => Promise.resolve([]),
    claimOutbound: () => Promise.resolve([invite]),
  });
  const res = await handle(post(), deps);
  assertEquals(await res.json(), { claimed: 1, sent: 1, pushed: 0, retry: 0 });
  assertEquals(sent[0]?.to, "wanjiru@learner.test");
  assertEquals(
    sent[0]?.subject,
    "Heltz Driving Academy added you on DriveRush",
  );
  assertStringIncludes(
    sent[0]?.text ?? "",
    "https://driverush.ke/pass?invite=8c2e1d4f-3b5a-4d9e-8a7b-2f3e4d5c6b7a",
  );
  assertEquals(sent[0]?.idempotencyKey, `outbound/${invite.email_id}`);
  assertEquals(outboundAcks, [[9, invite.email_id, "sent"]]);
  // Unsubscribe from all emails (owner, 2026-12-21): the link names the
  // email, never the address, so someone with no account can use it.
  const all = /\/account\/notifications\/unsubscribe\?t=([^"\s&]+)/.exec(
    sent[0]?.text ?? "",
  )?.[1];
  const claim = await readUnsubscribeToken(
    decodeURIComponent(all ?? ""),
    TOKEN_SECRET,
  );
  assertEquals(claim?.mail, invite.email_id);
  assertStringIncludes(sent[0]?.html ?? "", "Unsubscribe from all emails");
  assertStringIncludes(
    sent[0]?.headers?.["List-Unsubscribe"] ?? "",
    "/account/notifications/unsubscribe?t=",
  );
});

Deno.test(
  "leaves one whose params do not fit for another try, unsent",
  async () => {
    const { deps, sent, outboundAcks } = fakes({
      claim: () => Promise.resolve([]),
      claimOutbound: () =>
        Promise.resolve([{ ...invite, params: { school: "Heltz" } }]),
    });
    const res = await handle(post(), deps);
    assertEquals(await res.json(), {
      claimed: 1,
      sent: 0,
      pushed: 0,
      retry: 1,
    });
    assertEquals(sent.length, 0);
    assertEquals(outboundAcks, [[9, invite.email_id, "retry"]]);
  },
);

Deno.test("attaches the agreement to a deal notice", async () => {
  const { deps, sent } = fakes({
    claim: () => Promise.resolve([]),
    claimOutbound: () =>
      Promise.resolve([
        {
          ...invite,
          kind: "deal_notice",
          to_email: "owner@heltz.test",
          params: {
            school: "Heltz Driving Academy",
            dealId: "9d3f2e5a-4c6b-4e0f-9b8c-3a4f5e6d7c8b",
            schoolId: "ae4a3f6b-5d7c-4f1a-ac9d-4b5a6f7e8d9c",
            slug: "heltz",
            percent: 25,
            startsOn: "2026-12-09",
            endsOn: "2027-06-08",
            note: null,
            createdAt: "2026-12-09T08:00:00Z",
            first: true,
            minPriceKes: 100,
            priceKes: 700,
          },
        },
      ]),
  });
  await handle(post(), deps);
  const pdf = sent[0]?.attachments?.[0];
  assertEquals(pdf?.contentType, "application/pdf");
  assertStringIncludes(atob(pdf?.contentBase64 ?? "").slice(0, 8), "%PDF");
  // Essential (owner, 2026-12-21): it still comes after unsubscribing, so
  // it says so, and carries no mail-app Unsubscribe.
  assertStringIncludes(
    sent[0]?.html ?? "",
    "Unsubscribe from all other emails",
  );
  assertEquals(sent[0]?.headers?.["List-Unsubscribe"], undefined);
});

// ----- Resend's batch (2026-12-12) -----

const second: Claimed = {
  ...row,
  msg_id: 8,
  notification_id: "22222222-2222-2222-2222-222222222222",
  email: "admin@heltz.test",
};

function batchFakes(status: BatchStatus, over: Partial<Deps> = {}) {
  const calls: { emails: Email[]; key: string }[] = [];
  const made = fakes({
    claim: () => Promise.resolve([row, second]),
    sendBatch: (emails, key) => {
      calls.push({ emails, key });
      return Promise.resolve(status);
    },
    now: () => Date.UTC(2026, 11, 12, 16, 0, 5),
    ...over,
  });
  return { ...made, calls };
}

Deno.test("sends the claimed notifications in one batch call", async () => {
  const { deps, calls, sent, acks } = batchFakes("sent");
  const res = await handle(post(), deps);
  assertEquals(await res.json(), { claimed: 2, sent: 2, pushed: 0, retry: 0 });
  assertEquals(calls.length, 1);
  assertEquals(
    calls[0]!.emails.map((e) => e.to),
    ["owner@heltz.test", "admin@heltz.test"],
  );
  assertMatch(calls[0]!.key, /^notifications\/2026-12-12\/[0-9a-f]{64}$/);
  assertEquals(sent.length, 0);
  assertEquals(acks.map(([id, , state]) => [id, state]).sort(), [
    [7, "sent"],
    [8, "sent"],
  ]);
});

Deno.test("a batch tried again the same day is the same batch", async () => {
  const early = batchFakes("sent");
  await handle(post(), early.deps);
  // Later the same day, claimed in the other order (acks lost, say).
  const late = batchFakes("sent", {
    claim: () => Promise.resolve([second, row]),
    now: () => Date.UTC(2026, 11, 12, 23, 59, 0),
  });
  await handle(post(), late.deps);
  assertEquals(late.calls[0]!.key, early.calls[0]!.key);
  const byTo = (c: typeof early.calls) =>
    [...c[0]!.emails].sort((a, b) => a.to.localeCompare(b.to));
  assertEquals(byTo(late.calls), byTo(early.calls));
});

Deno.test(
  "leaves the whole batch for later when Resend cannot take it",
  async () => {
    const { deps, sent, acks } = batchFakes("retry");
    const res = await handle(post(), deps);
    assertEquals(await res.json(), {
      claimed: 2,
      sent: 0,
      pushed: 0,
      retry: 2,
    });
    assertEquals(sent.length, 0);
    assertEquals(
      acks.every(([, , state]) => state === "retry"),
      true,
    );
  },
);

Deno.test(
  "sends a refused batch one by one, so one bad email fails alone",
  async () => {
    const { deps, calls, sent, acks } = batchFakes("rejected", {
      send: (email) =>
        Promise.resolve(
          email.to === "admin@heltz.test"
            ? { sent: false, via: "resend" }
            : { sent: true, via: "resend" },
        ),
    });
    const res = await handle(post(), deps);
    assertEquals(calls.length, 1);
    assertEquals(await res.json(), {
      claimed: 2,
      sent: 1,
      pushed: 0,
      retry: 1,
    });
    assertEquals(acks, [
      [7, row.notification_id, "sent"],
      [8, second.notification_id, "retry"],
    ]);
    assertEquals(sent.length, 0);
  },
);

// ── Web push (2026-12-12) ───────────────────────────────────────────────

const phone = (id: string): PushTarget => ({
  id,
  endpoint: `https://push.example/${id}`,
  p256dh: "B".repeat(87),
  auth: "a".repeat(22),
});

const nudge: Claimed = {
  msg_id: 21,
  notification_id: "22222222-2222-2222-2222-222222222222",
  recipient_id: "3f8d7ce4-4f15-41de-b225-38f4071af31b",
  email: "amina@learner.test",
  name: "Amina",
  kind: "streak_at_risk",
  school_name: null,
  params: { days: 6, v: 0 },
  path: "/go/drive?nudge=streak_at_risk",
  channel: "push",
  subscriptions: [phone("p1"), phone("p2")],
};

Deno.test(
  "a push goes to every phone with the bell's short words, never as an email",
  async () => {
    const got: [string, PushMessage][] = [];
    const { deps, sent, pushAcks } = fakes({
      claim: () => Promise.resolve([nudge]),
      push: (target, message) => {
        got.push([target.id, message]);
        return Promise.resolve(target.id === "p1" ? "ok" : "gone");
      },
    });
    const res = await handle(post(), deps);
    assertEquals(await res.json(), {
      claimed: 1,
      sent: 0,
      pushed: 1,
      retry: 0,
    });
    assertEquals(sent.length, 0);
    assertEquals(got.map(([id]) => id).sort(), ["p1", "p2"]);
    const message = got[0]![1];
    assertEquals(message.tag, "streak_at_risk");
    assertEquals(
      message.url,
      "https://driverush.ke/go/drive?nudge=streak_at_risk&ch=push",
    );
    assertMatch(message.title, /\S/);
    assertEquals(pushAcks, [
      [
        21,
        nudge.notification_id,
        { state: "sent", ok: ["p1"], failed: [], gone: ["p2"] },
      ],
    ]);
  },
);

Deno.test(
  "a push no phone took goes back to the database as no_push (then an email)",
  async () => {
    const { deps, pushAcks } = fakes({
      claim: () => Promise.resolve([nudge]),
      push: () => Promise.resolve("gone"),
    });
    await handle(post(), deps);
    assertEquals(pushAcks[0]?.[2].state, "no_push");
    assertEquals(pushAcks[0]?.[2].gone, ["p1", "p2"]);
  },
);

Deno.test(
  "a push that failed is tried again; a sender that throws is a failure",
  async () => {
    const { deps, pushAcks } = fakes({
      claim: () => Promise.resolve([nudge]),
      push: (target) =>
        target.id === "p1"
          ? Promise.resolve("failed")
          : Promise.reject(new Error("boom")),
    });
    const res = await handle(post(), deps);
    assertEquals((await res.json()).retry, 1);
    assertEquals(pushAcks[0]?.[2], {
      state: "retry",
      ok: [],
      failed: ["p1", "p2"],
      gone: [],
    });
  },
);

Deno.test(
  "without a VAPID pair every push is no_push, and the emails still go",
  async () => {
    const { deps, sent, pushAcks } = fakes({
      claim: () => Promise.resolve([nudge, row]),
    });
    const res = await handle(post(), deps);
    assertEquals(await res.json(), {
      claimed: 2,
      sent: 1,
      pushed: 0,
      retry: 0,
    });
    assertEquals(sent.length, 1);
    assertEquals(pushAcks[0]?.[2].state, "no_push");
  },
);

Deno.test("pushAck and pushUrl", () => {
  assertEquals(pushAck([]).state, "no_push");
  assertEquals(
    pushAck([
      { id: "a", outcome: "failed" },
      { id: "b", outcome: "gone" },
    ]).state,
    "retry",
  );
  assertEquals(
    pushUrl("https://driverush.ke/", "/leaderboard"),
    "https://driverush.ke/leaderboard?ch=push",
  );
  assertEquals(
    pushUrl("https://driverush.ke", null),
    "https://driverush.ke/account/notifications?ch=push",
  );
  assertEquals(
    pushUrl("https://driverush.ke", "https://evil.example"),
    "https://driverush.ke/account/notifications?ch=push",
  );
});
