/**
 * DriveRush's own emails, as the route tests see them (owner, 2026-12-09):
 * the database queues each in the change that causes it
 * (`public.outbound_emails`), and the Edge Function `notification-emails`
 * renders and sends it. A test reads the queued rows for one address and
 * renders them with the function's own words (`renderOutbound`), in the
 * order they were queued.
 */
import { renderOutbound } from "~shared/emails/outbound.ts";
import type { Attachment } from "~shared/send-email.ts";

import { serviceClient } from "../db/helpers";

export type QueuedEmail = {
  to: string;
  kind: string;
  params: unknown;
  subject: string;
  text: string;
  html: string;
  attachments: Attachment[];
};

/** The emails queued to one address, oldest first, as they would be sent. */
export async function queuedEmails(
  to: string,
  origin = "https://driverush.ke",
): Promise<QueuedEmail[]> {
  const { data, error } = await serviceClient()
    .from("outbound_emails")
    .select("id, kind, to_email, params")
    .eq("to_email", to.toLowerCase())
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const mail = renderOutbound(
      { id: row.id, kind: row.kind, to: row.to_email, params: row.params },
      origin,
    );
    if (!mail) throw new Error(`queued ${row.kind} does not render`);
    return {
      to: row.to_email,
      kind: row.kind,
      params: row.params,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      attachments: mail.attachments ?? [],
    };
  });
}
