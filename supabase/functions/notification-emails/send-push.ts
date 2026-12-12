/**
 * Web push (owner, 2026-12-12): one short message to one phone, through the
 * phone's push service (Google's, Apple's, Mozilla's), encrypted for it
 * (RFC 8291) and signed with DriveRush's VAPID pair (RFC 8292) by
 * `@negrel/webpush` (WebCrypto only, no Node). The pair is the Supabase
 * secret VAPID_KEYS (a JSON JWK pair, made by `npm run setup:production`);
 * its public half is the site's VAPID_PUBLIC_KEY, which the phone
 * subscribed with.
 *
 * The outcome is all the caller needs: `ok` (the push service took it),
 * `gone` (the phone unsubscribed or the browser forgot us: delete it) or
 * `failed` (try again later; three in a row and the phone is not used).
 */
import {
  ApplicationServer,
  type ExportedVapidKeys,
  importVapidKeys,
  PushMessageError,
  Urgency,
} from "@negrel/webpush";

/** A phone, as `claim_notification_emails` hands it over. */
export type PushTarget = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

/** What the service worker shows (`public/sw.js`, the push handler). */
export type PushMessage = {
  title: string;
  body: string;
  /** Where a tap opens, on the site. */
  url: string;
  /** The kind: a newer one of the same kind replaces the last. */
  tag: string;
};

export type PushOutcome = "ok" | "gone" | "failed";

export type Pusher = (
  target: PushTarget,
  message: PushMessage,
) => Promise<PushOutcome>;

/**
 * How long a push service keeps a message for a phone that is off: four
 * hours, so the 19:00 nudge never lands after midnight, when its streak is
 * already gone.
 */
export const PUSH_TTL_SECONDS = 4 * 3600;

/** The push sender for a VAPID pair; null when the pair is not set or broken. */
export async function makePusher(
  keys: string | undefined,
  subject: string | undefined,
): Promise<Pusher | null> {
  if (!keys || !subject) return null;
  let server: ApplicationServer;
  try {
    const vapidKeys = await importVapidKeys(
      JSON.parse(keys) as ExportedVapidKeys,
      { extractable: false },
    );
    server = await ApplicationServer.new({
      contactInformation: subject,
      vapidKeys,
    });
  } catch (error) {
    console.error(
      `[push] VAPID_KEYS cannot be read: ${error instanceof Error ? error.message : error}`,
    );
    return null;
  }
  return async (target, message) => {
    try {
      await server
        .subscribe({
          endpoint: target.endpoint,
          keys: { p256dh: target.p256dh, auth: target.auth },
        })
        .pushTextMessage(JSON.stringify(message), {
          ttl: PUSH_TTL_SECONDS,
          urgency: Urgency.Normal,
          // Topic: at most 32 URL-safe letters; a waiting one is replaced.
          topic: message.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32),
        });
      return "ok";
    } catch (error) {
      if (error instanceof PushMessageError && error.isGone()) return "gone";
      console.error(
        `[push] ${new URL(target.endpoint).host}: ${error instanceof Error ? error.message : error}`,
      );
      return "failed";
    }
  };
}
