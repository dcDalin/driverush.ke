import { describe, expect, it } from "vitest";

import { fitFontSize, textOf } from "./fit-number";
import { Money } from "./money";

describe("textOf", () => {
  it("reads the text inside nested elements", () => {
    expect(textOf(<Money>{"KES 12,854.56"}</Money>)).toBe("KES 12,854.56");
    expect(textOf(<>{["KES ", 1200]}</>)).toBe("KES 1200");
    expect(textOf(null)).toBe("");
    expect(textOf(false)).toBe("");
  });
});

describe("fitFontSize", () => {
  it("is the usual size or what fits, whichever is smaller", () => {
    expect(fitFontSize(13)).toBe(
      "min(var(--fit-max, 30px), calc(100cqi / 8.06))",
    );
  });
  it("gives a longer number a smaller share of the tile", () => {
    const share = (s: string) => Number(s.match(/\/ ([\d.]+)\)\)$/)![1]);
    expect(share(fitFontSize(16))).toBeGreaterThan(share(fitFontSize(9)));
  });
  it("never divides by nothing", () => {
    expect(fitFontSize(0)).toBe(fitFontSize(1));
  });
});
