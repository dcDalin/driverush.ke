/**
 * The shape of DriveRush's own emails: a heading, a few short paragraphs and
 * one button (one main action per screen, as in the app), then at most one
 * quiet link under it (`aside`), such as the help centre for schools.
 */
import { Button, Heading, Link, Text } from "react-email";

import { EmailLayout } from "./layout.tsx";
import { EMAIL } from "./theme.ts";

export type NoticeProps = {
  heading: string;
  lines: string[];
  button: { label: string; href: string };
  origin: string;
  footer: string;
  stop?: { href: string; label: string };
  /** A quiet line under the button: `text`, then a link (`label`). */
  aside?: NoticeAside;
};

export type NoticeAside = { text: string; label: string; href: string };

export function NoticeEmail({
  heading,
  lines,
  button,
  origin,
  footer,
  stop,
  aside,
}: NoticeProps) {
  return (
    <EmailLayout
      preview={lines[0] ?? heading}
      origin={origin}
      footer={footer}
      stop={stop}
    >
      <Heading
        as="h1"
        style={{
          fontSize: 22,
          lineHeight: "28px",
          fontWeight: 800,
          margin: "0 0 14px",
          color: EMAIL.ink,
        }}
      >
        {heading}
      </Heading>
      {lines.map((line, i) => (
        <Text
          key={i}
          style={{
            fontSize: 15,
            lineHeight: "24px",
            margin: "0 0 12px",
            color: EMAIL.ink2,
          }}
        >
          {line}
        </Text>
      ))}
      <Button
        href={button.href}
        style={{
          display: "inline-block",
          marginTop: 8,
          backgroundColor: EMAIL.rush,
          color: "#ffffff",
          fontSize: 15,
          fontWeight: 700,
          textDecoration: "none",
          borderRadius: 10,
          padding: "13px 22px",
        }}
      >
        {button.label}
      </Button>
      <Text
        style={{
          fontSize: 12,
          lineHeight: "18px",
          color: EMAIL.ink3,
          margin: "18px 0 0",
          wordBreak: "break-all",
        }}
      >
        Or open this link: {button.href}
      </Text>
      {aside ? (
        <Text
          style={{
            fontSize: 14,
            lineHeight: "22px",
            color: EMAIL.ink2,
            margin: "18px 0 0",
          }}
        >
          {aside.text}{" "}
          <Link
            href={aside.href}
            style={{ color: EMAIL.rush, fontWeight: 700 }}
          >
            {aside.label}
          </Link>
        </Text>
      ) : null}
    </EmailLayout>
  );
}
