import { describe, expect, it } from "vitest";

import { expiryWords, INVITE_DAYS, sentWords, statusBadge } from "./invites";

const NOW = Date.parse("2026-12-01T09:00:00Z");
const inDays = (d: number) => new Date(NOW + d * 864e5).toISOString();

describe("an invite's words", () => {
  it("lasts a few days", () => {
    expect(INVITE_DAYS).toBe(7);
  });

  it("says when a waiting invite expires", () => {
    expect(expiryWords({ status: "waiting", expires_at: inDays(7) }, NOW)).toBe(
      "Expires in 7 days (8 Dec)",
    );
    expect(
      expiryWords({ status: "waiting", expires_at: inDays(0.9) }, NOW),
    ).toBe("Expires tomorrow");
    expect(
      expiryWords({ status: "waiting", expires_at: inDays(0.2) }, NOW),
    ).toBe("Expires today");
  });

  it("says when an expired one ran out, and nothing for answered ones", () => {
    expect(
      expiryWords({ status: "expired", expires_at: inDays(-2) }, NOW),
    ).toBe("Expired on 29 Nov");
    for (const status of ["accepted", "declined", "withdrawn"])
      expect(expiryWords({ status, expires_at: inDays(3) }, NOW)).toBeNull();
  });

  it("counts the sends", () => {
    expect(sentWords({ sent_count: 1, last_sent_at: inDays(0) })).toBe(
      "Sent 1 Dec",
    );
    expect(sentWords({ sent_count: 3, last_sent_at: inDays(0) })).toBe(
      "Sent 3 times, last on 1 Dec",
    );
  });

  it("has a badge for every status", () => {
    expect(statusBadge("waiting")).toEqual({
      label: "Waiting",
      variant: "amber",
    });
    expect(statusBadge("expired").label).toBe("Expired");
    expect(statusBadge("accepted").variant).toBe("green");
    expect(statusBadge("declined").label).toBe("Declined");
    expect(statusBadge("withdrawn").label).toBe("Withdrawn");
  });
});
