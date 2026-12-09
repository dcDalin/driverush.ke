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
 * Sending well (owner, 2026-12-08): one Resend idempotency key per
 * notification, so a send that worked but whose ack was lost is never sent
 * twice on the retry; sends paced under Resend's rate limit (`pauseMs`
 * between them, 2 a second by default); a 429 or any failure is left in the
 * queue, to come back after its visibility time.
 */
import { z } from "zod";

import {
  readStopToken,
  sameBytes,
  signStopToken,
} from "../_shared/email-token.ts";
import { notificationEmail } from "../_shared/emails/notification.tsx";
import { renderOutbound } from "../_shared/emails/outbound.ts";
import type { Email, SendResult } from "../_shared/send-email.ts";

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
  send: (email: Email) => Promise<SendResult>;
  /** Milliseconds between two sends (Resend allows 2 a second); 0 in tests. */
  pauseMs?: number;
};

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

  const rows = await deps.claim(batch);
  let sent = 0;
  let retry = 0;
  let sends = 0;
  const pause = deps.pauseMs ?? 550;
  const paced = async () => {
    if (sends++ > 0 && pause > 0) await sleep(pause);
  };
  for (const row of rows) {
    await paced();
    try {
      const token = await signStopToken(
        { user: row.recipient_id, kind: row.kind },
        deps.tokenSecret,
      );
      // A token we cannot read back is a broken secret: never send it.
      if (!(await readStopToken(token, deps.tokenSecret)))
        throw new Error("token");
      const mail = notificationEmail({
        kind: row.kind,
        params: row.params,
        path: row.path,
        schoolName: row.school_name,
        name: row.name,
        origin: deps.siteUrl,
        stopHref: `${deps.siteUrl.replace(/\/$/, "")}/account/notifications/stop?t=${encodeURIComponent(token)}`,
      });
      const result = await deps.send({
        to: row.email,
        ...mail,
        idempotencyKey: `notification/${row.notification_id}`,
      });
      if (!result.sent) throw new Error(`not sent (${result.via})`);
      await deps.ack(row.msg_id, row.notification_id, "sent");
      sent += 1;
    } catch {
      // Left in the queue: it comes back after the visibility time.
      await deps.ack(row.msg_id, row.notification_id, "retry");
      retry += 1;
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
  return json(200, { claimed: rows.length + own.length, sent, retry });
}
