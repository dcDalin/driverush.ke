import { describe, expect, it } from "vitest";

import { reasonFor } from "../result";
import { isFinalSettleRefusal } from "./settle.server";

describe("isFinalSettleRefusal", () => {
  it("is final for a refusal that no retry changes", () => {
    for (const code of [
      "not_found",
      "amount_mismatch",
      "refunded",
      "no_payer",
      "no_branch",
    ]) {
      expect(isFinalSettleRefusal(reasonFor({ message: code })), code).toBe(
        true,
      );
    }
  });
  it("is not final for the generic message (the database was busy, say)", () => {
    expect(isFinalSettleRefusal(reasonFor({ message: "deadlock" }))).toBe(
      false,
    );
    expect(isFinalSettleRefusal("Something went wrong. Try again.")).toBe(
      false,
    );
  });
  it("is not final for the database's code rather than its message", () => {
    expect(isFinalSettleRefusal("amount_mismatch")).toBe(false);
  });
});
