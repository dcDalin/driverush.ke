import { describe, expect, it } from "vitest";

import { LeaderboardNameSchema, LeaderboardVisibleSchema } from "./leaderboard";

describe("leaderboard settings schemas", () => {
  it("keep a name trimmed, with single spaces", () => {
    expect(
      LeaderboardNameSchema.parse({
        intent: "set-name",
        displayName: "  Annie   the Driver ",
      }).displayName,
    ).toBe("Annie the Driver");
  });

  it("take an empty name: back to the default", () => {
    expect(
      LeaderboardNameSchema.parse({ intent: "set-name", displayName: "   " })
        .displayName,
    ).toBe("");
  });

  it("refuse an email, a link or a phone number, with a reason", () => {
    for (const [name, reason] of [
      ["ann@mail.com", /email/],
      ["see www.example", /link/],
      ["Call 0712 345 678", /phone/],
      ["A", /2 characters/],
    ] as const) {
      const parsed = LeaderboardNameSchema.safeParse({
        intent: "set-name",
        displayName: name,
      });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.message).toMatch(reason);
    }
  });

  it("read the switch", () => {
    expect(
      LeaderboardVisibleSchema.parse({
        intent: "set-visible",
        visible: "false",
      }).visible,
    ).toBe(false);
    expect(
      LeaderboardVisibleSchema.safeParse({
        intent: "set-visible",
        visible: "x",
      }).success,
    ).toBe(false);
  });
});
