import { afterEach, describe, expect, it, vi } from "vitest";

import { PushChangeSchema } from "~/schemas/notifications";

import { TEST_ENV } from "../../../test/support/test-env";
import { ASK_AGAIN_DAYS, askedRecently, keyBytes, notNow } from "./push";

const DAY = 86_400_000;

function fakeStorage() {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("web push in the browser", () => {
  it("turns the VAPID public key into the 65 bytes subscribe wants", () => {
    const bytes = keyBytes(TEST_ENV.VAPID_PUBLIC_KEY);
    expect(bytes.length).toBe(65);
    // An uncompressed P-256 point.
    expect(bytes[0]).toBe(4);
  });

  it(`asks again ${ASK_AGAIN_DAYS} days after Not now, not before`, () => {
    fakeStorage();
    const now = Date.UTC(2026, 11, 12);
    expect(askedRecently(now)).toBe(false);
    notNow(now);
    expect(askedRecently(now + (ASK_AGAIN_DAYS - 1) * DAY)).toBe(true);
    expect(askedRecently(now + ASK_AGAIN_DAYS * DAY)).toBe(false);
  });

  it("with no storage, asks (and never throws)", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(() => notNow()).not.toThrow();
    expect(askedRecently()).toBe(false);
  });
});

describe("what the phone sends /api/me/push", () => {
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc:def",
    keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
  };

  it("takes a browser's subscription as toJSON gives it", () => {
    expect(
      PushChangeSchema.safeParse({ intent: "save", subscription }).success,
    ).toBe(true);
    expect(
      PushChangeSchema.safeParse({
        intent: "save",
        subscription: { ...subscription, expirationTime: null },
        replaces: null,
      }).success,
    ).toBe(true);
  });

  it("refuses an address that is not https, and keys that are not keys", () => {
    for (const bad of [
      { ...subscription, endpoint: "http://push.example/x" },
      { ...subscription, endpoint: "javascript:alert(1)" },
      { ...subscription, keys: { p256dh: "short", auth: "a".repeat(22) } },
      {
        ...subscription,
        keys: { p256dh: "B".repeat(87), auth: "<script>".repeat(3) },
      },
    ]) {
      expect(
        PushChangeSchema.safeParse({ intent: "save", subscription: bad })
          .success,
      ).toBe(false);
    }
    expect(
      PushChangeSchema.safeParse({ intent: "remove", endpoint: "ftp://x" })
        .success,
    ).toBe(false);
  });
});
