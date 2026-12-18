/**
 * A school's agreement with DriveRush as a document (owner, 2026-12-03): the
 * deal in the same words as the email and the Agreement page
 * (`../emails/deal-words.ts`), as a PDF made with no library
 * (`simple-pdf.ts`). The deal notice email attaches it (sent by the Edge
 * Function `notification-emails`); the dashboard serves it at
 * `/school/:schoolId/agreement.pdf`. Plain TypeScript, for Deno and Node.
 */
import {
  agreementTitle,
  daySaid,
  dealLines,
  exampleLine,
  kesSaid,
  keepsSaid,
  momentSaid,
} from "../emails/deal-words.ts";
import { EMAIL } from "../emails/theme.ts";
import { renderPdf } from "./simple-pdf.ts";

export type AgreementInput = {
  school: string;
  deal: {
    id: string;
    driverush_percent: number;
    /** Live classes' points on top (owner, 2026-12-18); null without. */
    live_percent?: number | null;
    starts_on: string;
    ends_on: string;
    note: string | null;
    created_at: string;
    acknowledged_at?: string | null;
  };
  /** The lowest price any school may set (the plan's min_school_price_kes). */
  minPriceKes: number;
  /** The school's price now, for a worked example. */
  priceKes: number | null;
  /** Where the owner reads it on the dashboard. */
  pageUrl: string;
};

/** The agreement's PDF bytes. */
export function agreementPdf(input: AgreementInput): Uint8Array<ArrayBuffer> {
  const { deal } = input;
  const facts = {
    school: input.school,
    percent: deal.driverush_percent,
    livePercent: deal.live_percent ?? null,
    minPriceKes: input.minPriceKes,
    startsOn: deal.starts_on,
    endsOn: deal.ends_on,
    note: deal.note,
  };
  const example = exampleLine(facts.percent, input.priceKes, facts.livePercent);
  const set = momentSaid(deal.created_at);
  return renderPdf({
    title: agreementTitle(input.school),
    band: "DriveRush",
    bandColor: EMAIL.rush,
    blocks: [
      { kind: "title", text: agreementTitle(input.school) },
      {
        kind: "small",
        text: `Set by DriveRush on ${set}. Reference ${deal.id.slice(0, 8).toUpperCase()}.`,
      },
      { kind: "rule" },
      { kind: "heading", text: "In short" },
      {
        kind: "bullet",
        text: `DriveRush keeps ${keepsSaid(facts.percent, facts.livePercent)}.`,
      },
      {
        kind: "bullet",
        text: `Your lowest price: ${kesSaid(facts.minPriceKes)}.`,
      },
      {
        kind: "bullet",
        text: `From ${daySaid(facts.startsOn)} to ${daySaid(facts.endsOn)}.`,
      },
      { kind: "space", points: 6 },
      { kind: "heading", text: "The deal" },
      ...dealLines(facts).map((text) => ({ kind: "para" as const, text })),
      ...(example ? [{ kind: "para" as const, text: example }] : []),
      { kind: "rule" },
      {
        kind: "small",
        text: deal.acknowledged_at
          ? `The school's owner said they read it on ${momentSaid(deal.acknowledged_at)}.`
          : `The school's owner reads it on the dashboard and says they have read it: ${input.pageUrl}`,
      },
    ],
    footer: `DriveRush (driverush.ke). The deal DriveRush set for ${input.school}. Each change is a new deal, sent the same way and kept on the dashboard.`,
  });
}

/** Bytes as base64, for an email attachment (Web APIs: Deno and Node). */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
