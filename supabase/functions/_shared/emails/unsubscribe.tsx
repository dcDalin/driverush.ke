/**
 * "Unsubscribe from all emails" (owner, 2026-12-21): people wrote in
 * asking for no more emails, so every email DriveRush sends carries a clear
 * way out under its card, never a small grey link: a heading, a line, and
 * a real button to `/account/notifications/unsubscribe?t=` (a signed token,
 * `../email-token.ts`). A notification also offers to stop only its own
 * kind. The few emails about a school's money and agreement still go after
 * unsubscribing (`essential`), and say so.
 *
 * The block is drawn by `EmailLayout` for the email being built inside
 * `withUnsubscribe`, so every message builder gets it without each one
 * passing it down; the plain-text part gets the same words at its end.
 * Rendering is synchronous, so the value set here is only ever the one
 * email's.
 */
import { Button, Link, Section, Text } from "react-email";

import { EMAIL } from "./theme.ts";

export type Unsubscribe = {
  /** The signed "Unsubscribe from all emails" link. */
  href: string;
  /** An email that still comes after unsubscribing (a school's deal, its bank). */
  essential?: boolean;
  /** A notification's own kind: "stop only these" as a second way. */
  kind?: { label: string; href: string };
};

let current: Unsubscribe | null = null;

/** Builds an email with its unsubscribe block, and the same words in its text. */
export function withUnsubscribe<T extends { text: string }>(
  unsubscribe: Unsubscribe | null | undefined,
  build: () => T,
): T {
  if (!unsubscribe) return build();
  const before = current;
  current = unsubscribe;
  try {
    const mail = build();
    return { ...mail, text: `${mail.text}\n\n${unsubscribeText(unsubscribe)}` };
  } finally {
    current = before;
  }
}

/**
 * RFC 8058: mail apps show their own Unsubscribe button and POST to the
 * link. Only on emails that unsubscribing stops.
 */
export function unsubscribeHeaders(
  unsubscribe: Unsubscribe | null | undefined,
): Record<string, string> | undefined {
  if (!unsubscribe || unsubscribe.essential) return undefined;
  return {
    "List-Unsubscribe": `<${unsubscribe.href}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

const HEADING = "Don't want these emails?";
const HEADING_ESSENTIAL = "Don't want our other emails?";
const LINE =
  "One tap and DriveRush stops emailing you. You still see everything in the app, and you can turn emails back on in your notification settings.";
const LINE_ESSENTIAL =
  "This email is about your school's money or its agreement with DriveRush, so it always comes. One tap stops every other email.";
const BUTTON = "Unsubscribe from all emails";
const BUTTON_ESSENTIAL = "Unsubscribe from all other emails";

export function unsubscribeText(u: Unsubscribe): string {
  return [
    "----",
    u.essential ? HEADING_ESSENTIAL : HEADING,
    u.essential ? LINE_ESSENTIAL : LINE,
    `${u.essential ? BUTTON_ESSENTIAL : BUTTON}: ${u.href}`,
    ...(u.kind
      ? [`Or stop only "${u.kind.label}" emails: ${u.kind.href}`]
      : []),
  ].join("\n");
}

/** The block under the card, for the email being built (else nothing). */
export function UnsubscribeBlock() {
  const u = current;
  if (!u) return null;
  return (
    <Section
      style={{
        marginTop: 16,
        backgroundColor: EMAIL.card,
        borderRadius: 14,
        border: `1px solid ${EMAIL.line}`,
        padding: "20px 24px",
      }}
    >
      <Text
        style={{
          fontSize: 16,
          lineHeight: "22px",
          fontWeight: 800,
          margin: "0 0 6px",
          color: EMAIL.ink,
        }}
      >
        {u.essential ? HEADING_ESSENTIAL : HEADING}
      </Text>
      <Text
        style={{
          fontSize: 14,
          lineHeight: "22px",
          margin: "0 0 14px",
          color: EMAIL.ink2,
        }}
      >
        {u.essential ? LINE_ESSENTIAL : LINE}
      </Text>
      <Button
        href={u.href}
        style={{
          display: "inline-block",
          backgroundColor: EMAIL.card,
          color: EMAIL.ink,
          border: `2px solid ${EMAIL.ink}`,
          fontSize: 15,
          fontWeight: 700,
          textDecoration: "none",
          borderRadius: 10,
          padding: "11px 20px",
        }}
      >
        {u.essential ? BUTTON_ESSENTIAL : BUTTON}
      </Button>
      {u.kind ? (
        <Text
          style={{
            fontSize: 14,
            lineHeight: "22px",
            margin: "14px 0 0",
            color: EMAIL.ink2,
          }}
        >
          Or{" "}
          <Link
            href={u.kind.href}
            style={{
              color: EMAIL.ink,
              fontWeight: 700,
              textDecoration: "underline",
            }}
          >
            stop only &ldquo;{u.kind.label}&rdquo; emails
          </Link>
          .
        </Text>
      ) : null}
    </Section>
  );
}
