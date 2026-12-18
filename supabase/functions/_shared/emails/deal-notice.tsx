/**
 * A school's deal with DriveRush (owner, 2026-12-03), emailed to its owner
 * at the hand-over and on every change: the deal in plain words
 * (`deal-words.ts`, the same as the Agreement page and the PDF), its facts
 * at a glance, and one button to the agreement on the dashboard. The
 * agreement itself rides along as a PDF attachment (the sender's job).
 */
import { Button, Heading, Link, Section, Text } from "react-email";

import {
  type DealFacts,
  daySaid,
  dealLines,
  exampleLine,
  kesSaid,
  keepsSaid,
} from "./deal-words.ts";
import { EmailLayout } from "./layout.tsx";
import { EMAIL } from "./theme.ts";

/** The line under the button that leads to the help centre's guide. */
export const DEAL_GUIDE_TEXT =
  "Questions about your deal? Our guide explains each part in plain words.";
export const DEAL_GUIDE_LABEL = "Your deal with DriveRush";

export type DealNoticeProps = DealFacts & {
  /** The first deal (the hand-over) or a change. */
  first: boolean;
  /** The school's price now, for a worked example. */
  priceKes: number | null;
  /** The Agreement page on the dashboard. */
  href: string;
  /** The help centre's guide to the deal (`/help/your-deal-with-driverush`). */
  guideHref: string;
  origin: string;
  footer: string;
};

export function DealNotice(props: DealNoticeProps) {
  const lines = dealLines(props);
  const example = exampleLine(props.percent, props.priceKes, props.livePercent);
  const heading = props.first
    ? `Your deal with DriveRush`
    : `Your deal with DriveRush is changing`;
  const facts: [string, string][] = [
    ["DriveRush keeps", keepsSaid(props.percent, props.livePercent)],
    ["Your lowest price", kesSaid(props.minPriceKes)],
    ["From", daySaid(props.startsOn)],
    ["To", daySaid(props.endsOn)],
  ];
  return (
    <EmailLayout
      preview={lines[0] ?? heading}
      origin={props.origin}
      footer={props.footer}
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
      <Section
        style={{
          backgroundColor: EMAIL.paper,
          borderRadius: 12,
          padding: "12px 16px",
          margin: "0 0 16px",
        }}
      >
        {facts.map(([label, value]) => (
          <Text
            key={label}
            style={{
              fontSize: 14,
              lineHeight: "22px",
              margin: 0,
              color: EMAIL.ink2,
            }}
          >
            {label}: <strong style={{ color: EMAIL.ink }}>{value}</strong>
          </Text>
        ))}
      </Section>
      {[...lines, ...(example ? [example] : [])].map((line, i) => (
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
      <Text
        style={{
          fontSize: 15,
          lineHeight: "24px",
          margin: "0 0 12px",
          color: EMAIL.ink2,
        }}
      >
        The agreement is attached as a PDF. It is also on your dashboard: open
        it there and accept it. Until you do, you cannot add or take new
        students.
      </Text>
      <Button
        href={props.href}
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
        Open and accept it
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
        Or open this link: {props.href}
      </Text>
      <Text
        style={{
          fontSize: 14,
          lineHeight: "22px",
          margin: "18px 0 0",
          color: EMAIL.ink2,
        }}
      >
        {DEAL_GUIDE_TEXT}{" "}
        <Link
          href={props.guideHref}
          style={{ color: EMAIL.rush, fontWeight: 700 }}
        >
          {DEAL_GUIDE_LABEL}
        </Link>
      </Text>
    </EmailLayout>
  );
}
