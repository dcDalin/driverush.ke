import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { TEST_ENV } from "../../../test/support/test-env";
import {
  CLIENT_KEYS,
  parseServerEnv,
  pickClientEnv,
  SERVER_KEYS,
} from "./schema";

const ok = { ...TEST_ENV } as Record<string, string | undefined>;
const without = (key: string) => ({ ...ok, [key]: undefined });

describe("the settings", () => {
  it("accept the test environment's complete set", () => {
    expect(parseServerEnv(ok).APP_ENV).toBe("test");
  });

  it("name every missing setting at once", () => {
    const run = () =>
      parseServerEnv({ NODE_ENV: "development", APP_ENV: "development" });
    expect(run).toThrow(/SUPABASE_URL/);
    expect(run).toThrow(/PAYSTACK_SECRET_KEY/);
    expect(run).toThrow(/CRON_SECRET/);
    expect(run).toThrow(/\.env\.example/);
  });

  it("have no optional switches: each of them is required", () => {
    for (const key of [
      "APP_ORIGIN",
      "SUPABASE_SECRET_KEY",
      "SESSION_SECRET",
      "HONEYPOT_SECRET",
      "PAYSTACK_SECRET_KEY",
      "EMAIL_TOKEN_SECRET",
      "CRON_SECRET",
      "POSTHOG_PROJECT_TOKEN",
      "GA_MEASUREMENT_ID",
      "META_PIXEL_ID",
      "TIKTOK_PIXEL_ID",
    ])
      expect(() => parseServerEnv(without(key)), key).toThrow(key);
  });

  it("keep short secrets out", () => {
    expect(() => parseServerEnv({ ...ok, SESSION_SECRET: "short" })).toThrow(
      /SESSION_SECRET must be at least 32/,
    );
  });

  it("refuse a public key in the secret key's place", () => {
    expect(() =>
      parseServerEnv({ ...ok, PAYSTACK_SECRET_KEY: "pk_test_1" }),
    ).toThrow(/Paystack secret key/);
  });

  it("take real money only in production, and nowhere else", () => {
    const hosted = {
      ...ok,
      RESEND_API_KEY: "re_1",
      MAILPIT_URL: undefined,
      PAYSTACK_API_BASE: undefined,
    };
    // Production still accepts Paystack's test key (live since 2026-12-08).
    expect(parseServerEnv({ ...hosted, APP_ENV: "production" }).APP_ENV).toBe(
      "production",
    );
    expect(
      parseServerEnv({
        ...hosted,
        APP_ENV: "production",
        PAYSTACK_SECRET_KEY: "sk_live_1",
      }).APP_ENV,
    ).toBe("production");
    for (const appEnv of ["development", "test"])
      expect(() =>
        parseServerEnv({
          ...hosted,
          APP_ENV: appEnv,
          PAYSTACK_SECRET_KEY: "sk_live_1",
        }),
      ).toThrow(/never hold the sk_live_ key/);
  });

  it("mock payments locally, and pay on Paystack itself in production", () => {
    expect(parseServerEnv(ok).PAYSTACK_API_BASE).toBe("http://127.0.0.1:5738");
    expect(() =>
      parseServerEnv({
        ...ok,
        APP_ENV: "development",
        PAYSTACK_API_BASE: undefined,
      }),
    ).toThrow(/pays on the local stand-in/);
    const production = {
      ...ok,
      APP_ENV: "production",
      RESEND_API_KEY: "re_1",
      MAILPIT_URL: undefined,
    };
    expect(() => parseServerEnv(production)).toThrow(
      /pays on Paystack itself: leave PAYSTACK_API_BASE out/,
    );
    expect(
      parseServerEnv({ ...production, PAYSTACK_API_BASE: undefined })
        .PAYSTACK_API_BASE,
    ).toBe("https://api.paystack.co");
  });

  it("send real email from production only", () => {
    expect(() => parseServerEnv({ ...ok, APP_ENV: "production" })).toThrow(
      /RESEND_API_KEY/,
    );
    expect(() => parseServerEnv({ ...ok, RESEND_API_KEY: "re_1" })).toThrow(
      /must not send real email/,
    );
    expect(() => parseServerEnv(without("MAILPIT_URL"))).toThrow(
      /MAILPIT_URL is required/,
    );
  });

  it("give the browser public values only", () => {
    const client = pickClientEnv(parseServerEnv(ok));
    expect(Object.keys(client).sort()).toEqual([...CLIENT_KEYS].sort());
    for (const key of Object.keys(client))
      expect(key).not.toMatch(/SECRET|SERVICE_ROLE|RESEND|CRON|PAYSTACK/);
  });

  it("are each described in .env.example", () => {
    const example = readFileSync(
      join(__dirname, "../../../.env.example"),
      "utf8",
    );
    for (const key of SERVER_KEYS) {
      if (key === "NODE_ENV") continue;
      expect(example, key).toMatch(new RegExp(`^#?\\s*${key}=`, "m"));
    }
  });
});
