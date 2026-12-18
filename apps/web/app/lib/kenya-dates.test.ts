import { describe, expect, it } from "vitest";

import { kenyaDate, kenyaDates } from "./kenya-dates";

const SEPT = new Date("2026-09-09T15:05:00Z");
const NAIROBI = { timeZone: "Africa/Nairobi" } as const;

describe("kenyaDates", () => {
  it("writes September's short month as Sep, never Sept", () => {
    expect(
      kenyaDates({ ...NAIROBI, day: "numeric", month: "short" }).format(SEPT),
    ).toBe("9 Sep");
    expect(
      kenyaDate(SEPT, {
        ...NAIROBI,
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    ).toBe("Wed, 9 Sep 2026");
  });

  it("leaves the other months and long names alone", () => {
    const dec = new Date("2026-12-09T15:05:00Z");
    expect(kenyaDate(dec, { ...NAIROBI, day: "numeric", month: "short" })).toBe(
      "9 Dec",
    );
    expect(
      kenyaDate(SEPT, { ...NAIROBI, month: "long", year: "numeric" }),
    ).toBe("September 2026");
  });

  it("keeps a 24-hour clock and plain spaces", () => {
    const out = kenyaDate(SEPT, {
      ...NAIROBI,
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    expect(out).toBe("9 Sep, 18:05");
    expect([...out].map((c) => c.charCodeAt(0))).not.toContain(0x202f);
    expect([...out].map((c) => c.charCodeAt(0))).not.toContain(0xa0);
  });

  it("follows a 12-hour clock when asked", () => {
    expect(
      kenyaDate(SEPT, { ...NAIROBI, hour: "numeric", hour12: true }),
    ).toMatch(/^6\s?pm$/i);
  });
});
