/**
 * The welcome and follow-up emails' look (owner, 2026-12-08). The welcomes
 * are sent once, when someone joins DriveRush (a learner after `/welcome`)
 * or a school's team (an owner or an admin accepting their invite); the
 * follow-ups come from the daily and weekly jobs
 * (`notification_follow_ups.sql`). Warmer than the notices: a big hello,
 * numbered steps or a few numbers, a price when there is one, one button,
 * the learner's invite link, and a card saying real people are here for
 * anything, with the phone and email to reach them. The words are in
 * `app/lib/email/messages.ts` (welcomes) and `follow-up-words.ts`; this is
 * only the look, and `welcomeText` the plain-text twin.
 */
import { Button, Heading, Link, Section, Text } from "react-email";

import { EmailLayout } from "./layout.tsx";
import { EMAIL } from "./theme.ts";

export type WelcomeStep = { title: string; body: string };

export type WelcomeContact = {
  /** E.164, for the `tel:` link. */
  phone: string;
  phoneDisplay: string;
  email: string;
};

export type WelcomeProps = {
  /** A short line above the heading ("Welcome to DriveRush"). */
  kicker: string;
  heading: string;
  lines: string[];
  steps?: WelcomeStep[];
  /** A few numbers in a row (a school's week). */
  stats?: { label: string; value: number }[];
  /** A price box ("The full course, one month": KES 1,200, was ...). */
  price?: { label: string; value: string; note: string };
  button: { label: string; href: string };
  /**
   * The help card: its heading, a line or two, and optionally a link to
   * guides (the help centre for schools) above the phone and email.
   */
  help: {
    heading: string;
    lines: string[];
    guides?: { label: string; href: string };
  };
  contact: WelcomeContact;
  /**
   * The learner's own invite link and what it earns (`docs/invites.md`),
   * with a ready WhatsApp message, and a line for their driving school.
   */
  invite?: {
    heading: string;
    lines: string[];
    href: string;
    whatsappHref: string;
  };
  signOff: string;
  origin: string;
  footer: string;
  /** A one-click way to stop this kind of email (the follow-ups). */
  stop?: { href: string; label: string };
};

/** The same email as plain text, for the `text` part. */
export function welcomeText(
  props: Omit<WelcomeProps, "origin" | "kicker">,
): string {
  const { contact } = props;
  return [
    props.heading,
    "",
    ...props.lines,
    ...(props.stats?.length
      ? ["", ...props.stats.map((s) => `${s.label}: ${s.value}`)]
      : []),
    ...(props.steps?.length
      ? ["", ...props.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.body}`)]
      : []),
    ...(props.price
      ? ["", `${props.price.label}: ${props.price.value}`, props.price.note]
      : []),
    "",
    `${props.button.label}: ${props.button.href}`,
    "",
    ...(props.invite
      ? [
          props.invite.heading,
          ...props.invite.lines,
          props.invite.href,
          `Share on WhatsApp: ${props.invite.whatsappHref}`,
          "",
        ]
      : []),
    props.help.heading,
    ...props.help.lines,
    ...(props.help.guides
      ? [`Step-by-step guides: ${props.help.guides.href}`]
      : []),
    `Call us: ${contact.phoneDisplay}`,
    `Email: ${contact.email}`,
    "",
    props.signOff,
    "",
    props.footer,
    ...(props.stop ? [`${props.stop.label} ${props.stop.href}`] : []),
  ].join("\n");
}

const body = {
  fontSize: 15,
  lineHeight: "24px",
  margin: "0 0 12px",
  color: EMAIL.ink2,
} as const;

export function WelcomeEmail(props: WelcomeProps) {
  const { contact } = props;
  return (
    <EmailLayout
      preview={props.lines[0] ?? props.heading}
      origin={props.origin}
      footer={props.footer}
      stop={props.stop}
    >
      <Text
        style={{
          fontSize: 12,
          lineHeight: "16px",
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: EMAIL.rush,
          margin: "0 0 8px",
        }}
      >
        {props.kicker}
      </Text>
      <Heading
        as="h1"
        style={{
          fontSize: 26,
          lineHeight: "32px",
          fontWeight: 800,
          letterSpacing: "-0.01em",
          margin: "0 0 14px",
          color: EMAIL.ink,
        }}
      >
        {props.heading}
      </Heading>
      {props.lines.map((line, i) => (
        <Text key={i} style={body}>
          {line}
        </Text>
      ))}

      {props.stats?.length ? (
        <table
          role="presentation"
          cellPadding={0}
          cellSpacing={0}
          style={{ width: "100%", margin: "4px 0 16px" }}
        >
          <tbody>
            <tr>
              {props.stats.map((stat) => (
                <td
                  key={stat.label}
                  style={{
                    width: `${100 / props.stats!.length}%`,
                    padding: "0 4px",
                    verticalAlign: "top",
                  }}
                >
                  <div
                    style={{
                      backgroundColor: EMAIL.paper,
                      borderRadius: 10,
                      padding: "12px 6px",
                      textAlign: "center",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 26,
                        lineHeight: "30px",
                        fontWeight: 800,
                        color: EMAIL.ink,
                      }}
                    >
                      {stat.value}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        lineHeight: "16px",
                        color: EMAIL.ink3,
                      }}
                    >
                      {stat.label}
                    </div>
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      ) : null}

      <Section style={{ margin: "8px 0 4px" }}>
        {(props.steps ?? []).map((step, i) => (
          <table
            key={step.title}
            role="presentation"
            cellPadding={0}
            cellSpacing={0}
            style={{ width: "100%", margin: "0 0 14px" }}
          >
            <tbody>
              <tr>
                <td style={{ width: 40, verticalAlign: "top" }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      lineHeight: "28px",
                      borderRadius: 14,
                      backgroundColor: EMAIL.codeBg,
                      color: EMAIL.rush,
                      fontSize: 14,
                      fontWeight: 800,
                      textAlign: "center",
                    }}
                  >
                    {i + 1}
                  </div>
                </td>
                <td style={{ verticalAlign: "top" }}>
                  <Text
                    style={{
                      fontSize: 15,
                      lineHeight: "22px",
                      fontWeight: 700,
                      margin: "3px 0 2px",
                      color: EMAIL.ink,
                    }}
                  >
                    {step.title}
                  </Text>
                  <Text
                    style={{
                      fontSize: 14,
                      lineHeight: "22px",
                      margin: 0,
                      color: EMAIL.ink2,
                    }}
                  >
                    {step.body}
                  </Text>
                </td>
              </tr>
            </tbody>
          </table>
        ))}
      </Section>

      {props.price ? (
        <Section
          style={{
            backgroundColor: EMAIL.codeBg,
            borderRadius: 12,
            padding: "14px 18px",
            margin: "4px 0 18px",
          }}
        >
          <Text
            style={{
              fontSize: 13,
              lineHeight: "18px",
              fontWeight: 700,
              margin: 0,
              color: EMAIL.ink2,
            }}
          >
            {props.price.label}
          </Text>
          <Text
            style={{
              fontSize: 28,
              lineHeight: "34px",
              fontWeight: 800,
              margin: "2px 0",
              color: EMAIL.rush,
            }}
          >
            {props.price.value}
          </Text>
          <Text
            style={{
              fontSize: 13,
              lineHeight: "20px",
              margin: 0,
              color: EMAIL.ink2,
            }}
          >
            {props.price.note}
          </Text>
        </Section>
      ) : null}

      <Button
        href={props.button.href}
        style={{
          display: "inline-block",
          marginTop: 4,
          backgroundColor: EMAIL.rush,
          color: "#ffffff",
          fontSize: 16,
          fontWeight: 700,
          textDecoration: "none",
          borderRadius: 10,
          padding: "14px 26px",
          borderBottom: `3px solid ${EMAIL.rushDeep}`,
        }}
      >
        {props.button.label}
      </Button>

      {props.invite ? (
        <Section
          style={{
            border: `2px dashed ${EMAIL.rush}`,
            borderRadius: 12,
            padding: "18px 18px 16px",
            margin: "26px 0 0",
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
            {props.invite.heading}
          </Text>
          {props.invite.lines.map((line, i) => (
            <Text key={i} style={{ ...body, fontSize: 14, lineHeight: "22px" }}>
              {line}
            </Text>
          ))}
          <Text
            style={{
              fontSize: 15,
              lineHeight: "22px",
              fontWeight: 700,
              margin: "0 0 12px",
              color: EMAIL.ink,
              backgroundColor: EMAIL.codeBg,
              borderRadius: 8,
              padding: "10px 12px",
              wordBreak: "break-all",
            }}
          >
            {props.invite.href.replace(/^https?:\/\//, "")}
          </Text>
          <Button
            href={props.invite.whatsappHref}
            style={{
              display: "inline-block",
              backgroundColor: EMAIL.whatsapp,
              color: "#ffffff",
              fontSize: 15,
              fontWeight: 700,
              textDecoration: "none",
              borderRadius: 10,
              padding: "12px 20px",
            }}
          >
            Share on WhatsApp
          </Button>
        </Section>
      ) : null}

      <Section
        style={{
          backgroundColor: EMAIL.paper,
          borderRadius: 12,
          padding: "18px 18px 6px",
          margin: "26px 0 0",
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
          {props.help.heading}
        </Text>
        {props.help.lines.map((line, i) => (
          <Text key={i} style={{ ...body, fontSize: 14, lineHeight: "22px" }}>
            {line}
          </Text>
        ))}
        <Text style={{ ...body, fontSize: 14, lineHeight: "22px" }}>
          {props.help.guides ? (
            <>
              Step-by-step guides:{" "}
              <Link
                href={props.help.guides.href}
                style={{ color: EMAIL.rush, fontWeight: 700 }}
              >
                {props.help.guides.label}
              </Link>
              <br />
            </>
          ) : null}
          Call us:{" "}
          <Link
            href={`tel:${contact.phone}`}
            style={{ color: EMAIL.rush, fontWeight: 700 }}
          >
            {contact.phoneDisplay}
          </Link>
          <br />
          Email:{" "}
          <Link
            href={`mailto:${contact.email}`}
            style={{ color: EMAIL.rush, fontWeight: 700 }}
          >
            {contact.email}
          </Link>
        </Text>
      </Section>

      <Text style={{ ...body, margin: "22px 0 0", whiteSpace: "pre-line" }}>
        {props.signOff}
      </Text>
      <Text
        style={{
          fontSize: 12,
          lineHeight: "18px",
          color: EMAIL.ink3,
          margin: "18px 0 0",
          wordBreak: "break-all",
        }}
      >
        Button not working? Open this link: {props.button.href}
      </Text>
    </EmailLayout>
  );
}
