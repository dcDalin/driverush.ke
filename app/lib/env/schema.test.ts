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
    expect(run).toThrow(/SESSION_SECRET/);
    expect(run).toThrow(/\.env\.example/);
  });

  it("have no optional switches: each of them is required", () => {
    for (const key of [
      "APP_ORIGIN",
      "SUPABASE_SECRET_KEY",
      "SESSION_SECRET",
      "HONEYPOT_SECRET",
      "EMAIL_TOKEN_SECRET",
      "POSTHOG_PROJECT_TOKEN",
      "GA_MEASUREMENT_ID",
      "META_PIXEL_ID",
      "TIKTOK_PIXEL_ID",
      "VAPID_PUBLIC_KEY",
    ])
      expect(() => parseServerEnv(without(key)), key).toThrow(key);
  });

  it("keep short secrets out", () => {
    expect(() => parseServerEnv({ ...ok, SESSION_SECRET: "short" })).toThrow(
      /SESSION_SECRET must be at least 32/,
    );
  });

  it("hold no Paystack setting: the key is Supabase's alone", () => {
    expect(SERVER_KEYS.filter((key) => key.startsWith("PAYSTACK"))).toEqual([]);
  });

  it("hold no email sender: Supabase sends every email", () => {
    expect(
      SERVER_KEYS.filter((key) =>
        ["RESEND_API_KEY", "EMAIL_FROM", "MAILPIT_URL"].includes(key),
      ),
    ).toEqual([]);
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
