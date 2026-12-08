/**
 * A notification by email (owner, 2026-11-30): the same words as the bell
 * (`../notification-kinds.ts`), a button to where it opens, and a one-click
 * "Stop these emails" for that kind. Plain text alongside. A follow-up
 * (owner, 2026-12-08: `follow-up-words.ts`) is the warmer welcome look
 * instead, with the "Talk to us" card, and a reply reaches a person. Every
 * one is tagged with its kind, so Resend counts opens and clicks by kind.
 */
import { CONTACT } from "../contact.ts";
import { notificationWords } from "../notification-kinds.ts";
import { followUpWords } from "./follow-up-words.ts";
import { NoticeEmail } from "./notice.tsx";
import { renderEmail } from "./render.ts";
import { WelcomeEmail, welcomeText } from "./welcome.tsx";

export type NotificationEmailInput = {
  kind: string;
  params: unknown;
  /** Where it opens on the site (a path), else the site itself. */
  path: string | null;
  schoolName: string | null;
  /** The recipient's name, for a follow-up's hello. */
  name?: string | null;
  origin: string;
  /** The signed "Stop these emails" link. */
  stopHref: string;
};

export function notificationEmail(input: NotificationEmailInput): {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  tags: { name: string; value: string }[];
  replyTo?: string;
} {
  // RFC 8058: mail apps show their own "Unsubscribe" and POST to the link.
  const headers = {
    "List-Unsubscribe": `<${input.stopHref}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
  // Resend's tag values: ASCII letters, digits, `_` and `-` only.
  const tags = [{ name: "kind", value: input.kind.replace(/[^\w-]/g, "_") }];
  const followUp = followUpWords({
    kind: input.kind,
    params: input.params,
    name: input.name ?? null,
    origin: input.origin,
    path: input.path,
  });
  if (followUp) {
    const { subject, ...words } = followUp;
    const props = {
      ...words,
      contact: CONTACT,
      signOff: "Karibu sana,\nThe DriveRush team",
      stop: { href: input.stopHref, label: "Stop these emails." },
    };
    return {
      subject,
      headers,
      tags,
      replyTo: CONTACT.email,
      html: renderEmail(<WelcomeEmail {...props} origin={input.origin} />),
      text: welcomeText(props),
    };
  }
  const words = notificationWords(input.kind, input.params);
  const href = `${input.origin.replace(/\/$/, "")}${input.path ?? "/"}`;
  const footer = input.schoolName
    ? `You get this as one of ${input.schoolName}'s people on DriveRush. Choose what you hear in your notification settings.`
    : "You get this from DriveRush. Choose what you hear in your notification settings.";
  const lines = words.body ? [words.body] : [];
  return {
    subject: words.title,
    headers,
    tags,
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
