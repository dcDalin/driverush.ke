import { describe, expect, it } from "vitest";

import { bankSearchKey, matchBanks } from "./bank-search";

// Names as Paystack spells them (its Kenyan list, 2026-12-16).
const banks = [
  { code: "68", name: "Equity Bank" },
  { code: "57", name: "I & M Bank Kenya Ltd" },
  { code: "01", name: "KCB Bank" },
  { code: "63", name: "Prime Bank" },
  { code: "31", name: "Stanbic Bank" },
];
const names = (q: string) => matchBanks(banks, q).map((b) => b.name);

describe("the bank picker's search", () => {
  it("compares letters and digits only", () => {
    expect(bankSearchKey("I & M Bank Kenya Ltd")).toBe("imbankkenyaltd");
    expect(bankSearchKey("  I&M ")).toBe("im");
  });

  it("finds I & M Bank however the owner writes it", () => {
    for (const q of ["I&M", "i&m", "I & M", "IM", "i&m bank", "I-M"]) {
      expect(names(q)[0]).toBe("I & M Bank Kenya Ltd");
    }
  });

  it("puts banks whose name starts with it first, then the rest by name", () => {
    expect(names("I&M")).toEqual(["I & M Bank Kenya Ltd", "Prime Bank"]);
    expect(names("ank")).toEqual([
      "Equity Bank",
      "I & M Bank Kenya Ltd",
      "KCB Bank",
      "Prime Bank",
      "Stanbic Bank",
    ]);
    expect(names("stan")).toEqual(["Stanbic Bank"]);
  });

  it("lists every bank by name when nothing, or only symbols, is typed", () => {
    const all = banks.map((b) => b.name);
    expect(names("")).toEqual(all);
    expect(names(" % & ")).toEqual(all);
    expect(names("zzz")).toEqual([]);
  });
});
