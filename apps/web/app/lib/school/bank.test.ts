/**
 * The bank rules' early change in the dashboard's words (`bank.ts`).
 */
import { describe, expect, it } from "vitest";

import { allowedSaid } from "./bank";

describe("allowedSaid", () => {
  const now = new Date("2026-12-19T09:00:00Z");

  it("says until when DriveRush allowed a different bank, in Nairobi", () => {
    expect(allowedSaid({ allowed_until: "2026-12-25T22:30:00Z" }, now)).toBe(
      "DriveRush allowed you to send a different bank until 26 December 2026.",
    );
  });

  it("says nothing without an early change", () => {
    expect(allowedSaid({ allowed_until: null })).toBeNull();
    expect(allowedSaid(null)).toBeNull();
  });

  it("says nothing once the early change is over", () => {
    expect(
      allowedSaid({ allowed_until: "2026-12-19T08:00:00Z" }, now),
    ).toBeNull();
  });
});
