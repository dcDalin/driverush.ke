/**
 * The app's way to send one email: the shared sender
 * (`supabase/functions/_shared/send-email.ts`, also used by the Edge
 * Functions) with the server's own settings. See that file for the
 * settings (RESEND_API_KEY, MAILPIT_URL, EMAIL_FROM).
 */
import { getServerEnv } from "~/lib/env/env.server";
import {
  type Attachment,
  type Email,
  sendEmail as send,
  type SendResult,
} from "~shared/send-email.ts";

export type { Attachment, Email, SendResult };

export function sendEmail(
  email: Email,
  options: {
    source?: Record<string, string | undefined>;
    fetchFn?: typeof fetch;
  } = {},
): Promise<SendResult> {
  return send(email, { source: options.source ?? getServerEnv(), ...options });
}
