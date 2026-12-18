import { describe, expect, it } from "vitest";

import {
  claimPending,
  INVITE_ALPHABET,
  INVITE_CODE_LENGTH,
  inviteMessage,
  inviteUrl,
  normaliseInviteCode,
  REWARD_DAYS,
  REWARD_LINE,
} from "./code";

describe("the invite code alphabet", () => {
  it("has 31 characters and nothing that reads as something else", () => {
    expect(INVITE_ALPHABET).toHaveLength(31);
    expect(new Set(INVITE_ALPHABET).size).toBe(31);
    for (const lookAlike of ["0", "O", "1", "I", "L"])
      expect(INVITE_ALPHABET).not.toContain(lookAlike);
    expect(INVITE_ALPHABET).toBe(INVITE_ALPHABET.toUpperCase());
  });
});

describe("normaliseInviteCode", () => {
  it("accepts a code as typed: any case, spaces around", () => {
    expect(normaliseInviteCode(" ab2cd3ef ")).toBe("AB2CD3EF");
    expect(normaliseInviteCode("8SUJ3J7R")).toBe("8SUJ3J7R");
  });

  it("refuses anything that cannot be a code", () => {
    for (const bad of [
      "",
      "ABCDEFG",
      "ABCDEFGHJ",
      "ABCDEFG0",
      "ABCDEFGO",
      "ABCDEFGI",
      "ABCDEFGL",
      "ABCD EFG",
      "ABCD-EFG",
      "../../etc",
    ])
      expect(normaliseInviteCode(bad), bad).toBeNull();
    expect(normaliseInviteCode(null)).toBeNull();
    expect(normaliseInviteCode(12345678)).toBeNull();
    expect("ABCDEFGH").toHaveLength(INVITE_CODE_LENGTH);
  });
});

describe("the link and its words", () => {
  it("is the site's /i/<code>", () => {
    expect(inviteUrl("AB2CD3EF")).toBe("https://driverush.ke/i/AB2CD3EF");
    expect(inviteUrl("AB2CD3EF", "http://localhost:5736/")).toBe(
      "http://localhost:5736/i/AB2CD3EF",
    );
  });

  it("travels with plain words: the link, no em dash", () => {
    const words = inviteMessage("https://driverush.ke/i/AB2CD3EF");
    expect(words).toContain("https://driverush.ke/i/AB2CD3EF");
    expect(words).not.toMatch(/—/);
    expect(REWARD_LINE).toContain(`${REWARD_DAYS} days free`);
    expect(REWARD_LINE).not.toMatch(/—/);
  });
});

describe("claimPending", () => {
  it("sees the readable marker cookie, and only it", () => {
    expect(claimPending("a=1; dr_ref_pending=1")).toBe(true);
    expect(claimPending("dr_ref_pending=1")).toBe(true);
    expect(claimPending("dr_ref=ABCDEFGH")).toBe(false);
    expect(claimPending("")).toBe(false);
  });
});
