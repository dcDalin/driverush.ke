/**
 * Every DriveRush email's frame (React Email): the logo and name, one card,
 * and a footer saying why the person got it. Phone first: one column, a
 * 520px card that narrows, big tap targets.
 */
import type * as React from "react";
import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";

import { EMAIL } from "./theme.ts";

export function EmailLayout({
  preview,
  origin,
  footer,
  stop,
  children,
}: {
  /** The line inboxes show after the subject. */
  preview: string;
  /** The site the email's links go to (the logo always comes from the live site). */
  origin: string;
  /** Why they got this email. */
  footer: string;
  /** A one-click way to stop this kind of email (notification emails). */
  stop?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          margin: 0,
          backgroundColor: EMAIL.paper,
          fontFamily: EMAIL.font,
          color: EMAIL.ink,
        }}
      >
        <Container style={{ maxWidth: 520, padding: "28px 16px" }}>
          <Section style={{ paddingBottom: 16 }}>
            {/* Not a link: the button is the email's first and only action. */}
            <Img
              src={EMAIL.logo}
              width={36}
              height={36}
              alt=""
              style={{
                display: "inline-block",
                verticalAlign: "middle",
                borderRadius: 8,
              }}
            />
            <span
              style={{
                display: "inline-block",
                verticalAlign: "middle",
                marginLeft: 10,
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: "-0.01em",
                color: EMAIL.ink,
              }}
            >
              DriveRush
            </span>
          </Section>
          <Section
            style={{
              backgroundColor: EMAIL.card,
              borderRadius: 14,
              border: `1px solid ${EMAIL.line}`,
              padding: "28px 24px",
            }}
          >
            {children}
          </Section>
          <Text
            style={{
              fontSize: 12,
              lineHeight: "18px",
              color: EMAIL.ink3,
              margin: "16px 4px 0",
            }}
          >
            {footer}
            {stop ? (
              <>
                {" "}
                <Link href={stop.href} style={{ color: EMAIL.ink3 }}>
                  {stop.label}
                </Link>
              </>
            ) : null}
          </Text>
          <Hr style={{ borderColor: EMAIL.line, margin: "12px 4px" }} />
          <Text style={{ fontSize: 12, color: EMAIL.ink3, margin: "0 4px" }}>
            DriveRush, the Model Town Board course for Kenya.{" "}
            <Link href={origin} style={{ color: EMAIL.ink3 }}>
              driverush.ke
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
