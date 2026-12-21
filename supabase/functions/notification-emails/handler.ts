/**
 * The notification-emails Edge Function's work (owner, 2026-11-30), kept
 * apart from Deno.serve so `deno test` runs it with fakes:
 *
 *   1. only a POST with the right bearer secret (pg_cron's call, from Vault)
 *      gets in, compared in constant time; anything else is 401 or 405 with
 *      no detail;
 *   2. the body is optional: `{ "batch": 1..100 }`, checked with zod;
 *   3. it claims waiting emails, renders each with the same words as the
 *      bell, sends it (Resend, or Mailpit locally) and acknowledges it:
 *      sent, or left for another try (the database gives up after five);
 *   4. then the same for DriveRush's own emails (owner, 2026-12-09: invites,
 *      hand-overs, deals, bank decisions, welcomes), queued by the change
 *      that causes them (`outbound_emails`) and rendered from their params
 *      (`_shared/emails/outbound.ts`). Their queue wakes this function the
 *      moment the change commits.
 *
 * Sending well (owner, 2026-12-08; batches 2026-12-12): the notification
 * emails claimed go to Resend in one batch call (`sendBatch`, up to 100),
 * so the 19:00 nudges are a handful of calls, not minutes of paced sends.
 * The batch's idempotency key is the day and a hash of its notification
 * ids, and every email in it is the same bytes all day (the stop link is
 * signed at the day's start, `signedAt`), so a batch that went but whose
 * acks were lost is answered, not sent again, when it comes back. A batch
 * Resend refuses as a whole (one bad address) is sent one by one, each
 * keyed on its notification, as is everything when there is no Resend key
 * (Mailpit locally) and DriveRush's own emails (some carry a PDF, which a
 * batch cannot). One-by-one sends are paced under Resend's rate limit
 * (`pauseMs`); a 429 or any failure is left in the queue, to come back
 * after its visibility time.
 *
 * Web push (owner, 2026-12-12): a notification the database chose to push
 * (the person has a phone that allowed it and the kind's push switch is
 * on) comes with the person's phones. Its short words (the bell's, from
 * `notification-kinds.ts`) go to every phone at once, 20 pushes in flight
 * at most, never through React Email. One phone took it: sent. None did
 * and some failed: tried again later. None is left (all gone, or none to
 * send to, or no VAPID pair here): `no_push`, and the database sends it as
 * an email instead when the email switch is on.
 */
import { z } from "zod";

import {
  readStopToken,
  readUnsubscribeToken,
  sameBytes,
  signStopToken,
  signUnsubscribeToken,
} from "../_shared/email-token.ts";
import { notificationEmail } from "../_shared/emails/notification.tsx";
import { renderOutbound } from "../_shared/emails/outbound.ts";
import { notificationWords } from "../_shared/notification-kinds.ts";
import {
  type BatchStatus,
  batchKey,
  type Email,
  type SendResult,
} from "../_shared/send-email.ts";
import type { PushMessage, PushOutcome, PushTarget } from "./send-push.ts";

export type Claimed = {
  msg_id: number;
  notification_id: string;
  recipient_id: string;
  email: string;
  name: string;
  kind: string;
  school_name: string | null;
  params: unknown;
  path: string | null;
  /** How it goes (2026-12-12); an older database says nothing: email. */
  channel?: "email" | "push" | null;
  /** For a push, the person's phones. */
  subscriptions?: PushTarget[] | null;
};

/** How a push went, phone by phone (`ack_notification_push`). */
export type PushAck = {
  state: "sent" | "retry" | "no_push";
  ok: string[];
  failed: string[];
  gone: string[];
};

/** One of DriveRush's own emails, claimed (`claim_outbound_emails`). */
export type ClaimedOutbound = {
  msg_id: number;
  email_id: string;
  kind: string;
  to_email: string;
  params: unknown;
};

export type Deps = {
  secret: string;
  tokenSecret: string;
  siteUrl: string;
  claim: (batch: number) => Promise<Claimed[]>;
  ack: (
    msgId: number,
    notificationId: string,
    state: "sent" | "retry",
  ) => Promise<void>;
  claimOutbound: (batch: number) => Promise<ClaimedOutbound[]>;
  ackOutbound: (
    msgId: number,
    emailId: string,
    state: "sent" | "retry",
  ) => Promise<void>;
  ackPush: (
    msgId: number,
    notificationId: string,
    ack: PushAck,
  ) => Promise<void>;
  /** One push to one phone; absent (no VAPID pair), every push is no_push. */
  push?: (target: PushTarget, message: PushMessage) => Promise<PushOutcome>;
  send: (email: Email) => Promise<SendResult>;
  /** Many emails in one call under one key (Resend's batch); absent, one by one. */
  sendBatch?: (emails: Email[], idempotencyKey: string) => Promise<BatchStatus>;
  /** Milliseconds between two sends (Resend allows 2 a second); 0 in tests. */
  pauseMs?: number;
  /** The time now (tests pin it). */
  now?: () => number;
};

const DAY_MS = 86_400_000;

/**
 * When a stop link is signed: the start of the UTC day, so an email is the
 * same bytes all day and a retried batch matches the first (a stop link
 * lasts a year, so the hours lost do not matter).
 */
export function signedAt(now: number): number {
  return Math.floor(now / DAY_MS) * DAY_MS;
}

/**
 * The signed "Unsubscribe from all emails" link (owner, 2026-12-21), for a
 * person (a notification) or one of DriveRush's own emails. Signed at the
 * day's start like the stop link; one we cannot read back is a broken
 * secret, and the email is not sent.
 */
export async function unsubscribeLink(
  to: { user: string } | { mail: string },
  deps: Pick<Deps, "tokenSecret" | "siteUrl">,
  at: number,
  now: number,
): Promise<string> {
  const token = await signUnsubscribeToken(to, deps.tokenSecret, at);
  if (!(await readUnsubscribeToken(token, deps.tokenSecret, now)))
    throw new Error("token");
  return `${deps.siteUrl.replace(/\/$/, "")}/account/notifications/unsubscribe?t=${encodeURIComponent(token)}`;
}

/** Pushes in flight at once: enough for the 19:00 burst, polite to the services. */
export const PUSH_LANES = 20;

/** A phone's outcomes for one notification, as the database takes them. */
export function pushAck(
  outcomes: readonly { id: string; outcome: PushOutcome }[],
): PushAck {
  const pick = (o: PushOutcome) =>
    outcomes.filter((x) => x.outcome === o).map((x) => x.id);
  const ok = pick("ok");
  const failed = pick("failed");
  return {
    state: ok.length > 0 ? "sent" : failed.length > 0 ? "retry" : "no_push",
    ok,
    failed,
    gone: pick("gone"),
  };
}

/** Where a push opens: the notification's page, marked as the push's. */
export function pushUrl(siteUrl: string, path: string | null): string {
  const base = siteUrl.replace(/\/$/, "");
  const to = path && path.startsWith("/") ? path : "/account/notifications";
  return `${base}${to}${to.includes("?") ? "&" : "?"}ch=push`;
}

/** Runs `work` over `items`, `limit` at a time. */
async function pool<T>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<void>,
) {
  let next = 0;
  const lane = async () => {
    while (next < items.length) await work(items[next++]!);
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, lane),
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const Body = z
  .object({ batch: z.number().int().min(1).max(100).optional() })
  .strict();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function authorised(request: Request, secret: string): boolean {
  const header = request.headers.get("Authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const encoder = new TextEncoder();
  return sameBytes(encoder.encode(given), encoder.encode(secret));
}

export async function handle(request: Request, deps: Deps): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "method" });
  if (!authorised(request, deps.secret))
    return json(401, { error: "unauthorised" });

  let batch = 50;
  const text = await request.text();
  if (text.trim()) {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return json(400, { error: "body" });
    }
    const parsed = Body.safeParse(raw);
    if (!parsed.success) return json(400, { error: "body" });
    batch = parsed.data.batch ?? batch;
  }

  const claimed = await deps.claim(batch);
  const rows = claimed.filter((r) => r.channel !== "push");
  const pushes = claimed.filter((r) => r.channel === "push");
  let pushed = 0;
  let sent = 0;
  let retry = 0;
  let sends = 0;
  const pause = deps.pauseMs ?? 550;
  const paced = async () => {
    if (sends++ > 0 && pause > 0) await sleep(pause);
  };
  const now = (deps.now ?? Date.now)();
  const at = signedAt(now);
  const ack = async (row: Claimed, state: "sent" | "retry") => {
    await deps.ack(row.msg_id, row.notification_id, state);
    if (state === "sent") sent += 1;
    else retry += 1;
  };

  // The pushes first: every phone of every notification, side by side.
  const jobs = pushes.flatMap((row) =>
    deps.push
      ? (row.subscriptions ?? []).map((target) => ({ row, target }))
      : [],
  );
  const outcomes = new Map<string, { id: string; outcome: PushOutcome }[]>();
  const messages = new Map<string, PushMessage>();
  for (const row of pushes) {
    const words = notificationWords(row.kind, row.params);
    messages.set(row.notification_id, {
      title: words.title,
      body: words.body,
      url: pushUrl(deps.siteUrl, row.path),
      tag: row.kind,
    });
    outcomes.set(row.notification_id, []);
  }
  await pool(jobs, PUSH_LANES, async ({ row, target }) => {
    let outcome: PushOutcome = "failed";
    try {
      outcome = await deps.push!(target, messages.get(row.notification_id)!);
    } catch {
      // A sender that throws is a failure, never a lost phone.
    }
    outcomes.get(row.notification_id)!.push({ id: target.id, outcome });
  });
  await pool(pushes, 10, async (row) => {
    const result = pushAck(outcomes.get(row.notification_id) ?? []);
    await deps.ackPush(row.msg_id, row.notification_id, result);
    if (result.state === "sent") pushed += 1;
    else if (result.state === "retry") retry += 1;
  });

  // Each email made first; one whose words or stop link fail is left.
  const ready: { row: Claimed; mail: Email }[] = [];
  for (const row of rows) {
    try {
      const token = await signStopToken(
        { user: row.recipient_id, kind: row.kind },
        deps.tokenSecret,
        at,
      );
      // A token we cannot read back is a broken secret: never send it.
      if (!(await readStopToken(token, deps.tokenSecret, now)))
        throw new Error("token");
      const unsubscribeHref = await unsubscribeLink(
        { user: row.recipient_id },
        deps,
        at,
        now,
      );
      const mail = notificationEmail({
        kind: row.kind,
        params: row.params,
        path: row.path,
        schoolName: row.school_name,
        name: row.name,
        origin: deps.siteUrl,
        stopHref: `${deps.siteUrl.replace(/\/$/, "")}/account/notifications/stop?t=${encodeURIComponent(token)}`,
        unsubscribeHref,
      });
      ready.push({
        row,
        mail: {
          to: row.email,
          ...mail,
          idempotencyKey: `notification/${row.notification_id}`,
        },
      });
    } catch {
      await ack(row, "retry");
    }
  }

  // Then all of them in one call, when Resend is there to take it.
  let status: BatchStatus = "unavailable";
  if (deps.sendBatch && ready.length > 0) {
    await paced();
    const key = await batchKey(
      "notifications",
      ready.map((r) => r.row.notification_id),
      new Date(at).toISOString().slice(0, 10),
    );
    status = await deps.sendBatch(
      ready.map((r) => r.mail),
      key,
    );
  }
  if (status === "sent" || status === "retry") {
    // Acks side by side: a batch of 100 is not 100 round trips in a row.
    await pool(ready, 10, ({ row }) => ack(row, status as "sent" | "retry"));
  } else {
    // One by one: no Resend key (Mailpit), or a batch refused as a whole.
    for (const { row, mail } of ready) {
      await paced();
      try {
        const result = await deps.send(mail);
        if (!result.sent) throw new Error(`not sent (${result.via})`);
        await ack(row, "sent");
      } catch {
        // Left in the queue: it comes back after the visibility time.
        await ack(row, "retry");
      }
    }
  }

  // Then DriveRush's own emails, a batch of their own.
  const own = await deps.claimOutbound(batch);
  for (const row of own) {
    try {
      const mail = renderOutbound(
        {
          id: row.email_id,
          kind: row.kind,
          to: row.to_email,
          params: row.params,
        },
        deps.siteUrl,
        await unsubscribeLink({ mail: row.email_id }, deps, at, now),
      );
      // Words the params do not fit: never sent, given up after five tries.
      if (!mail) throw new Error(`cannot render ${row.kind}`);
      await paced();
      const result = await deps.send(mail);
      if (!result.sent) throw new Error(`not sent (${result.via})`);
      await deps.ackOutbound(row.msg_id, row.email_id, "sent");
      sent += 1;
    } catch (error) {
      console.error(
        `[emails] ${row.kind} ${row.email_id}: ${error instanceof Error ? error.message : error}`,
      );
      await deps.ackOutbound(row.msg_id, row.email_id, "retry");
      retry += 1;
    }
  }
  return json(200, {
    claimed: claimed.length + own.length,
    sent,
    pushed,
    retry,
  });
}
