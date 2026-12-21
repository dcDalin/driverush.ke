/**
 * A notification by email (owner, 2026-11-30): the same words as the bell
 * (`../notification-kinds.ts`), a button to where it opens, and under the
 * card the clear "Unsubscribe from all emails" with "stop only these" for
 * that kind (`unsubscribe.tsx`). Plain text alongside. A follow-up
 * (owner, 2026-12-08: `follow-up-words.ts`) is the warmer welcome look
 * instead, with the "Talk to us" card, and a reply reaches a person. Every
 * one is tagged with its kind, so Resend counts opens and clicks by kind.
 */
import { CONTACT } from "../contact.ts";
import { KINDS, notificationWords } from "../notification-kinds.ts";
import { followUpWords } from "./follow-up-words.ts";
import { NoticeEmail } from "./notice.tsx";
import { renderEmail } from "./render.ts";
import {
  type Unsubscribe,
  unsubscribeHeaders,
  withUnsubscribe,
} from "./unsubscribe.tsx";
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
  /** The signed "Stop these emails" link (this kind only). */
  stopHref: string;
  /** The signed "Unsubscribe from all emails" link (owner, 2026-12-21). */
  unsubscribeHref: string;
};

/** A kind's name as the settings page says it. */
function kindLabel(kind: string): string {
  return KINDS.find((k) => k.key === kind)?.label ?? "these";
}

export function notificationEmail(input: NotificationEmailInput): {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  tags: { name: string; value: string }[];
  replyTo?: string;
} {
  // The clear way out under the card (owner, 2026-12-21): every email,
  // then this kind only. A mail app's own Unsubscribe (RFC 8058) stops
  // them all: that is what someone pressing it wants.
  const unsubscribe: Unsubscribe = {
    href: input.unsubscribeHref,
    kind: { label: kindLabel(input.kind), href: input.stopHref },
  };
  const headers = unsubscribeHeaders(unsubscribe)!;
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
    };
    return {
      subject,
      headers,
      tags,
      replyTo: CONTACT.email,
      ...withUnsubscribe(unsubscribe, () => ({
        html: renderEmail(<WelcomeEmail {...props} origin={input.origin} />),
        text: welcomeText(props),
      })),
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
    ...withUnsubscribe(unsubscribe, () => ({
      html: renderEmail(
        <NoticeEmail
          heading={words.title}
          lines={lines}
          button={{ label: "Open DriveRush", href }}
          origin={input.origin}
          footer={footer}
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
      ].join("\n"),
    })),
  };
}
