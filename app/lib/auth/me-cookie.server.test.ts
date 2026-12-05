import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import type { MyProfile } from "~/database/profiles/profile";

import { ME_MINUTES, meValue, readMeValue } from "./me-cookie.server";

const KEY = createHmac("sha256", "test-secret").update("k").digest();
const OTHER_KEY = createHmac("sha256", "other").update("k").digest();
const NOW = Date.parse("2026-12-05T09:00:00Z");

const amina: MyProfile = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "amina@learner.test",
  fullName: "Amina",
  username: "amina",
  isPrivate: false,
  avatarUrl: null,
  onboarded: true,
  createdAt: "2026-12-01T00:00:00Z",
};

describe("the wall's kept profile", () => {
  it("reads back what it kept, for the same person, in time", () => {
    const value = meValue(amina, NOW, KEY);
    expect(readMeValue(value, amina.id, NOW + 60_000, KEY)).toEqual(amina);
  });

  it("is read again once its minutes are up", () => {
    const value = meValue(amina, NOW, KEY);
    expect(
      readMeValue(value, amina.id, NOW + ME_MINUTES * 60_000 + 1, KEY),
    ).toBeNull();
  });

  it("is ignored for another account's session", () => {
    const value = meValue(amina, NOW, KEY);
    expect(readMeValue(value, "someone-else", NOW, KEY)).toBeNull();
  });

  it("is ignored when edited by hand or signed with another key", () => {
    const value = meValue(amina, NOW, KEY);
    const [body, sig] = value.split(".") as [string, string];
    const edited = Buffer.from(
      JSON.stringify({
        sub: amina.id,
        exp: NOW + 1e9,
        p: { ...amina, fullName: "Admin" },
      }),
    ).toString("base64url");
    expect(readMeValue(`${edited}.${sig}`, amina.id, NOW, KEY)).toBeNull();
    expect(readMeValue(`${body}.${sig}x`, amina.id, NOW, KEY)).toBeNull();
    expect(readMeValue(value, amina.id, NOW, OTHER_KEY)).toBeNull();
    expect(readMeValue("garbage", amina.id, NOW, KEY)).toBeNull();
    expect(readMeValue(null, amina.id, NOW, KEY)).toBeNull();
  });

  it("never keeps a profile not yet onboarded", () => {
    const value = meValue({ ...amina, onboarded: false }, NOW, KEY);
    expect(readMeValue(value, amina.id, NOW, KEY)).toBeNull();
  });
});
