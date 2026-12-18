import { describe, expect, it } from "vitest";

import { agreementPdf } from "~shared/pdf/agreement.ts";
import { wrap } from "~shared/pdf/simple-pdf.ts";

const input = {
  school: "Heltz Driving Academy",
  deal: {
    id: "8a8d6f0e-6d3b-4a7e-9a55-1f0f1c2b3d4e",
    driverush_percent: 25,
    starts_on: "2026-12-03",
    ends_on: "2027-06-03",
    note: "Launch partner rate (first schools).",
    created_at: "2026-12-03T07:00:00Z",
    acknowledged_at: null,
  },
  minPriceKes: 100,
  priceKes: 700,
  pageUrl: "https://driverush.ke/school/x/agreement",
};

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

describe("the agreement PDF", () => {
  it("is a whole PDF: header, objects, cross-reference table, end", () => {
    const pdf = text(agreementPdf(input));
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    // Every object the table lists starts where it says.
    const xrefAt = Number(/startxref\n(\d+)\n/.exec(pdf)?.[1]);
    expect(pdf.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const rows = pdf.slice(xrefAt).split("\n").slice(3);
    const offsets = rows
      .filter((r) => r.endsWith(" n "))
      .map((r) => Number(r.slice(0, 10)));
    expect(offsets.length).toBeGreaterThan(5);
    offsets.forEach((at, i) => {
      expect(pdf.slice(at, at + `${i + 1} 0 obj`.length)).toBe(
        `${i + 1} 0 obj`,
      );
    });
  });

  it("says the deal in the same words as the email", () => {
    const pdf = text(agreementPdf(input));
    expect(pdf).toContain("Heltz Driving Academy and DriveRush: the pass deal");
    expect(pdf).toContain("DriveRush keeps 25% of each pass.");
    expect(pdf).toContain("Your lowest price: KES 100.");
    // The worked example at the school's KES 700.
    expect(pdf).toContain("DriveRush keeps KES 175 and you get KES 525");
    // Brackets in the text are escaped inside the PDF's strings.
    expect(pdf).toContain("Launch partner rate \\(first schools\\).");
  });

  it("carries live classes when the deal has them", () => {
    const pdf = text(
      agreementPdf({ ...input, deal: { ...input.deal, live_percent: 10 } }),
    );
    expect(pdf).toContain(
      "DriveRush keeps 35% of each pass \\(10% of it for live classes\\).",
    );
    expect(pdf).toContain("Live classes are on.");
    expect(pdf).toContain("KES 245 \\(KES 70 of it for live classes\\)");
  });

  it("says when the owner read it", () => {
    const pdf = text(
      agreementPdf({
        ...input,
        deal: { ...input.deal, acknowledged_at: "2026-12-04T06:00:00Z" },
      }),
    );
    expect(pdf).toContain("said they read it on 4 December 2026");
  });

  it("wraps words to the page's width", () => {
    const lines = wrap("word ".repeat(200), 300, 11);
    expect(lines.length).toBeGreaterThan(5);
    // At 11 pt a line of "word word ..." fits about 11 words in 300 points.
    expect(lines[0]!.split(" ").length).toBeLessThan(14);
  });
});
