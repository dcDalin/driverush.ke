/**
 * DriveRush's own emails (owner, 2026-11-26): invites, hand-overs, "you've
 * been added", bank decisions. Sign-in codes stay with Supabase Auth.
 *
 *   RESEND_API_KEY  re_… : sent through Resend (production, previews).
 *   MAILPIT_URL     http://127.0.0.1:54724 : the local stack's Mailpit, so
 *                   local emails land beside the sign-in codes.
 *   neither         nothing is sent; the server logs one line.
 *   EMAIL_FROM      the sender, on a domain verified in Resend
 *                   (default "DriveRush <hello@driverush.ke>").
 *
 * Sending never fails the action that asked for it: the change is already
 * saved, so a bounced email is logged and the toast still says it worked.
 * The person can also find everything in the app.
 */
import { z } from "zod";

const emailEnvSchema = z.object({
  RESEND_API_KEY: z
    .string()
    .regex(/^re_\w+$/, "RESEND_API_KEY must be a re_ key")
    .optional(),
  MAILPIT_URL: z.url().optional(),
  EMAIL_FROM: z.string().min(3).optional(),
});

/** A file sent with the email, such as a school's agreement as a PDF. */
export type Attachment = {
  filename: string;
  /** The file's bytes, base64 (both Resend and Mailpit take it so). */
  contentBase64: string;
  contentType: string;
};

export type Email = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Extra headers, such as List-Unsubscribe for one-click stops. */
  headers?: Record<string, string>;
  /** Where a reply goes, when not the sender (the welcome emails: a person). */
  replyTo?: string;
  /**
   * Resend's tags (ASCII letters, digits, `_` and `-`): its dashboard and
   * webhooks count sends, opens and clicks by them, e.g. `kind: welcome_learner`.
   */
  tags?: { name: string; value: string }[];
  /**
   * Resend sends one email per key for 24 hours, so a retried request does
   * not send twice (e.g. `welcome-learner/<user id>`).
   */
  idempotencyKey?: string;
  attachments?: Attachment[];
};

type Fetch = typeof fetch;

const DEFAULT_FROM = "DriveRush <hello@driverush.ke>";

function splitFrom(from: string) {
  const match = /^(.*)<([^>]+)>\s*$/.exec(from);
  return match
    ? { name: match[1]!.trim(), email: match[2]!.trim() }
    : { name: "", email: from.trim() };
}

export type SendResult = { sent: boolean; via: "resend" | "mailpit" | "none" };

/**
 * Sends one email. Never throws: it says whether it went. Shared by the app
 * (Node, `process.env`) and the Edge Functions (Deno, `Deno.env`): the
 * caller hands in its settings.
 */
export async function sendEmail(
  email: Email,
  {
    source,
    fetchFn = fetch,
  }: { source: Record<string, string | undefined>; fetchFn?: Fetch },
): Promise<SendResult> {
  const parsed = emailEnvSchema.safeParse(source);
  const env = parsed.success ? parsed.data : {};
  if (!parsed.success) {
    // A set but malformed setting is not the same as none: say which.
    const bad = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    console.error(`[email] settings not valid (${bad}): nothing is sent`);
  }
  const from = env.EMAIL_FROM ?? DEFAULT_FROM;
  try {
    if (env.RESEND_API_KEY) {
      const res = await fetchFn("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          ...(email.idempotencyKey
            ? { "Idempotency-Key": email.idempotencyKey }
            : {}),
        },
        body: JSON.stringify({
          from,
          to: [email.to],
          subject: email.subject,
          text: email.text,
          html: email.html,
          ...(email.replyTo ? { reply_to: [email.replyTo] } : {}),
          ...(email.tags?.length ? { tags: email.tags } : {}),
          ...(email.headers ? { headers: email.headers } : {}),
          ...(email.attachments?.length
            ? {
                attachments: email.attachments.map((a) => ({
                  filename: a.filename,
                  content: a.contentBase64,
                  content_type: a.contentType,
                })),
              }
            : {}),
        }),
      });
      if (!res.ok) throw new Error(`Resend answered ${res.status}`);
      return { sent: true, via: "resend" };
    }
    if (env.MAILPIT_URL) {
      const sender = splitFrom(from);
      const res = await fetchFn(
        new URL("/api/v1/send", env.MAILPIT_URL).toString(),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            From: { Email: sender.email, Name: sender.name },
            To: [{ Email: email.to }],
            Subject: email.subject,
            Text: email.text,
            HTML: email.html,
            ...(email.replyTo ? { ReplyTo: [{ Email: email.replyTo }] } : {}),
            ...(email.tags?.length
              ? { Tags: email.tags.map((t) => `${t.name}:${t.value}`) }
              : {}),
            ...(email.headers ? { Headers: email.headers } : {}),
            ...(email.attachments?.length
              ? {
                  Attachments: email.attachments.map((a) => ({
                    Filename: a.filename,
                    Content: a.contentBase64,
                    ContentType: a.contentType,
                  })),
                }
              : {}),
          }),
        },
      );
      if (!res.ok) throw new Error(`Mailpit answered ${res.status}`);
      return { sent: true, via: "mailpit" };
    }
    if (parsed.success)
      console.info(`[email] not sent (no RESEND_API_KEY): ${email.subject}`);
    return { sent: false, via: "none" };
  } catch (error) {
    console.error(
      `[email] failed: ${email.subject}:`,
      error instanceof Error ? error.message : error,
    );
    return { sent: false, via: env.RESEND_API_KEY ? "resend" : "mailpit" };
  }
}

/** The most emails one Resend batch call takes. */
export const BATCH_MAX = 100;

/**
 * How a batch went:
 *   sent         Resend took every email (or had already, under this key).
 *   retry        nothing was sent (a 429, Resend down, the network): try later.
 *   rejected     Resend refused the batch as a whole (one bad email fails
 *                all of them): send them one by one, so only it fails.
 *   unavailable  no Resend key (Mailpit locally, or nothing): send one by one.
 */
export type BatchStatus = "sent" | "retry" | "rejected" | "unavailable";

/**
 * Sends up to `BATCH_MAX` emails in one Resend call (`POST /emails/batch`),
 * under one idempotency key: the same key with the same emails within 24
 * hours is answered with the first answer and sends nothing again. Never
 * throws. Attachments are not taken in a batch: a list with one is
 * `rejected`, for the caller to send one by one.
 */
export async function sendEmailBatch(
  emails: Email[],
  {
    source,
    idempotencyKey,
    fetchFn = fetch,
  }: {
    source: Record<string, string | undefined>;
    idempotencyKey: string;
    fetchFn?: Fetch;
  },
): Promise<BatchStatus> {
  const parsed = emailEnvSchema.safeParse(source);
  const env = parsed.success ? parsed.data : {};
  if (!env.RESEND_API_KEY) return "unavailable";
  if (emails.length === 0) return "sent";
  if (emails.length > BATCH_MAX || emails.some((e) => e.attachments?.length)) {
    return "rejected";
  }
  const from = env.EMAIL_FROM ?? DEFAULT_FROM;
  try {
    const res = await fetchFn("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(
        emails.map((email) => ({
          from,
          to: [email.to],
          subject: email.subject,
          text: email.text,
          html: email.html,
          ...(email.replyTo ? { reply_to: [email.replyTo] } : {}),
          ...(email.tags?.length ? { tags: email.tags } : {}),
          ...(email.headers ? { headers: email.headers } : {}),
        })),
      ),
    });
    if (res.ok) return "sent";
    if (res.status === 429 || res.status >= 500) {
      console.error(`[email] batch: Resend answered ${res.status}, later`);
      return "retry";
    }
    if (res.status === 409) {
      const body = (await res.json().catch(() => null)) as {
        name?: string;
      } | null;
      // The key names exactly these notifications: used before means they
      // went (the body differs only if the words changed since).
      if (body?.name === "invalid_idempotent_request") {
        console.warn(`[email] batch ${idempotencyKey} already sent`);
        return "sent";
      }
      return "retry";
    }
    console.error(`[email] batch: Resend refused it (${res.status})`);
    return "rejected";
  } catch (error) {
    console.error(
      "[email] batch failed:",
      error instanceof Error ? error.message : error,
    );
    return "retry";
  }
}

/** A batch's idempotency key: its kind, the day, and a hash of its ids. */
export async function batchKey(
  prefix: string,
  ids: readonly string[],
  day: string,
): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode([...ids].sort().join(",")),
  );
  const hex = [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${prefix}/${day}/${hex}`;
}
