import { describe, expect, it } from "vitest";

import { isWorkingDay, payoutDue } from "./dates";

describe("payoutDue: two working days after a payment", () => {
  it("a Monday's payment is paid on Wednesday", () => {
    expect(payoutDue("2026-12-14")).toBe("2026-12-16");
  });
  it("a Friday's payment is paid on Tuesday", () => {
    expect(payoutDue("2026-12-18")).toBe("2026-12-22");
  });
  it("a weekend's payment is paid on Tuesday", () => {
    expect(payoutDue("2026-12-19")).toBe("2026-12-22");
    expect(payoutDue("2026-12-20")).toBe("2026-12-22");
  });
  it("skips Christmas and Boxing Day", () => {
    expect(payoutDue("2026-12-23")).toBe("2026-12-28");
  });
  it("knows a working day", () => {
    expect(isWorkingDay("2026-12-15")).toBe(true);
    expect(isWorkingDay("2026-12-12")).toBe(false);
    expect(isWorkingDay("2026-12-13")).toBe(false);
  });
});
