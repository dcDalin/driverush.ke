import { describe, expect, it } from "vitest";

import {
  expectedInvites,
  expiryWords,
  INVITE_DAYS,
  sentWords,
  statusBadge,
} from "./invites";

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

describe("how many invites a page will count, ahead", () => {
  const counts = { waiting: 3, accepted: 10, expired: 2 };
  it("adds every status, or reads one", () => {
    expect(
      expectedInvites(counts, { status: "all", kind: "all", q: null }),
    ).toBe(15);
    expect(
      expectedInvites(counts, { status: "waiting", kind: "all", q: null }),
    ).toBe(3);
    expect(
      expectedInvites(counts, { status: "declined", kind: "all", q: null }),
    ).toBe(0);
  });
  it("cannot tell for a kind or a search", () => {
    expect(
      expectedInvites(counts, { status: "all", kind: "admin", q: null }),
    ).toBeNull();
    expect(
      expectedInvites(counts, { status: "all", kind: "all", q: "amina" }),
    ).toBeNull();
  });
});
