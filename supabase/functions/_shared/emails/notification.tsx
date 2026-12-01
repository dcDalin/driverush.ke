/**
 * A notification by email (owner, 2026-11-30): the same words as the bell
 * (`../notification-kinds.ts`), a button to where it opens, and a one-click
 * "Stop these emails" for that kind. Plain text alongside.
 */
import { notificationWords } from "../notification-kinds.ts";
import { NoticeEmail } from "./notice.tsx";
import { renderEmail } from "./render.ts";

export type NotificationEmailInput = {
  kind: string;
  params: unknown;
  /** Where it opens on the site (a path), else the site itself. */
  path: string | null;
  schoolName: string | null;
  origin: string;
  /** The signed "Stop these emails" link. */
  stopHref: string;
};

export function notificationEmail(input: NotificationEmailInput): {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
} {
  const words = notificationWords(input.kind, input.params);
  const href = `${input.origin.replace(/\/$/, "")}${input.path ?? "/"}`;
  const footer = input.schoolName
    ? `You get this as one of ${input.schoolName}'s people on DriveRush. Choose what you hear in your notification settings.`
    : "You get this from DriveRush. Choose what you hear in your notification settings.";
  const lines = words.body ? [words.body] : [];
  return {
    subject: words.title,
    // RFC 8058: mail apps show their own "Unsubscribe" and POST to the link.
    headers: {
      "List-Unsubscribe": `<${input.stopHref}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    html: renderEmail(
      <NoticeEmail
        heading={words.title}
        lines={lines}
        button={{ label: "Open DriveRush", href }}
        origin={input.origin}
        footer={footer}
        stop={{ href: input.stopHref, label: "Stop these emails." }}
      />,
    ),
    text: [
      words.title,
      "",
      ...lines,
      "",
      `Open DriveRush: ${href}`,
      "",
      footer,
      `Stop these emails: ${input.stopHref}`,
    ].join("\n"),
  };
}
