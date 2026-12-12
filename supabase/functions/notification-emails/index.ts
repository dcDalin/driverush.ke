/**
 * Edge Function `notification-emails` (owner, 2026-11-30): sends every
 * email DriveRush sends itself, the notification emails and (2026-12-09)
 * the invites, hand-overs, deals, bank decisions and welcomes the database
 * queues. pg_cron calls it every minute when something waits
 * (private.kick_notification_emails), and a change that queues an email
 * wakes it once it commits (private.queue_email), with a bearer secret from
 * Vault; `verify_jwt = false` in supabase/config.toml, since the secret is
 * the gate. The work is in handler.ts.
 */
import { createClient } from "@supabase/supabase-js";

import type { Database } from "../_shared/database.types.ts";
import { NotificationEmailsEnv, readEnv } from "../_shared/deno/env.ts";
import { sendEmail, sendEmailBatch } from "../_shared/send-email.ts";
import { makePusher, type PushTarget } from "./send-push.ts";
import { type Claimed, type ClaimedOutbound, handle } from "./handler.ts";

const settings = readEnv(NotificationEmailsEnv, Deno.env.toObject());
// The VAPID pair is read once per instance, not once per push.
const pusher = settings.ok
  ? makePusher(settings.env.VAPID_KEYS, settings.env.VAPID_SUBJECT)
  : Promise.resolve(null);

Deno.serve(async (request) => {
  if (!settings.ok) {
    console.error(
      `[notification-emails] settings missing or wrong: ${settings.problems.join(", ")}`,
    );
    return new Response(JSON.stringify({ error: "settings" }), { status: 500 });
  }
  const env = settings.env;
  const db = createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const push = await pusher;
  return handle(request, {
    secret: env.NOTIFICATION_EMAILS_SECRET,
    tokenSecret: env.EMAIL_TOKEN_SECRET,
    siteUrl: env.SITE_URL,
    claim: async (batch) => {
      const { data, error } = await db.rpc("claim_notification_emails", {
        p_batch: batch,
      });
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        ...row,
        channel: row.channel === "push" ? "push" : "email",
        subscriptions: (row.subscriptions ?? null) as PushTarget[] | null,
      })) as Claimed[];
    },
    ackPush: async (msgId, notificationId, ack) => {
      const { error } = await db.rpc("ack_notification_push", {
        p_msg_id: msgId,
        p_notification_id: notificationId,
        p_state: ack.state,
        p_ok: ack.ok,
        p_failed: ack.failed,
        p_gone: ack.gone,
      });
      if (error)
        console.error(`[notification-emails] push ack: ${error.message}`);
    },
    ...(push ? { push } : {}),
    ack: async (msgId, notificationId, state) => {
      const { error } = await db.rpc("ack_notification_email", {
        p_msg_id: msgId,
        p_notification_id: notificationId,
        p_state: state,
      });
      if (error) console.error(`[notification-emails] ack: ${error.message}`);
    },
    claimOutbound: async (batch) => {
      const { data, error } = await db.rpc("claim_outbound_emails", {
        p_batch: batch,
      });
      if (error) throw new Error(error.message);
      return (data ?? []) as ClaimedOutbound[];
    },
    ackOutbound: async (msgId, emailId, state) => {
      const { error } = await db.rpc("ack_outbound_email", {
        p_msg_id: msgId,
        p_email_id: emailId,
        p_state: state,
      });
      if (error) console.error(`[emails] ack: ${error.message}`);
    },
    // Paced only for Resend's rate limit: the local Mailpit has none, and a
    // paced backlog there outlives the local runtime's wall clock.
    pauseMs: env.RESEND_API_KEY ? 550 : 0,
    send: (email) =>
      sendEmail(email, {
        source: {
          RESEND_API_KEY: env.RESEND_API_KEY,
          MAILPIT_URL: env.MAILPIT_URL,
          EMAIL_FROM: env.EMAIL_FROM,
        },
      }),
    // Resend's batch (2026-12-12): the notification emails in one call.
    // Mailpit has none, so locally they go one by one, as before.
    ...(env.RESEND_API_KEY
      ? {
          sendBatch: (emails, idempotencyKey) =>
            sendEmailBatch(emails, {
              idempotencyKey,
              source: {
                RESEND_API_KEY: env.RESEND_API_KEY,
                EMAIL_FROM: env.EMAIL_FROM,
              },
            }),
        }
      : {}),
  });
});
