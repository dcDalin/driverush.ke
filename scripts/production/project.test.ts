import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { parseServerEnv, SERVER_KEYS } from "../../app/lib/env/schema";
import {
  backupDbUrl,
  backupStamp,
  GENERATED,
  GENERATED_KEYS,
  type GeneratedKey,
  GIVEN_KEYS,
  type GivenKey,
  LOCAL_ONLY,
  pickApiKeys,
  productionRow,
  PROJECT,
  RETIRED_FROM_VERCEL,
  siteSettings,
  SUPABASE_ONLY,
  VERCEL_REGION,
} from "./project";

const ROOT = join(import.meta.dirname, "../..");

const SUPABASE = {
  url: `https://${PROJECT.supabaseRef}.supabase.co`,
  publishableKey: "sb_publishable_x",
  secretKey: "sb_secret_x",
};
const generated = Object.fromEntries(
  GENERATED_KEYS.map((key) => [key, "g".repeat(GENERATED[key])]),
) as Record<GeneratedKey, string>;
const given = (): Record<GivenKey, string> => ({
  RESEND_API_KEY: "re_abc",
  GOOGLE_OAUTH_CLIENT_ID: "id.apps.googleusercontent.com",
  GOOGLE_OAUTH_SECRET: "GOCSPX-x",
  POSTHOG_PROJECT_TOKEN: "phc_abc",
  GA_MEASUREMENT_ID: "G-ABC123",
  META_PIXEL_ID: "1234567890",
  TIKTOK_PIXEL_ID: "ABCDEFGHIJ12",
});

describe("the live site's settings", () => {
  it("gives the site every setting it reads, except local-only ones", () => {
    const env = siteSettings(given(), generated, SUPABASE);
    expect(Object.keys(env).sort()).toEqual(
      SERVER_KEYS.filter((key) => !LOCAL_ONLY.includes(key)).sort(),
    );
  });

  it("passes the site's own check", () => {
    expect(
      parseServerEnv({
        ...siteSettings(given(), generated, SUPABASE),
        NODE_ENV: "production",
      }).APP_ENV,
    ).toBe("production");
  });

  it("keeps Paystack's key in Supabase only, and takes it out of Vercel", () => {
    const env = siteSettings(given(), generated, SUPABASE);
    expect(Object.keys(env).some((key) => key.startsWith("PAYSTACK"))).toBe(
      false,
    );
    expect(SUPABASE_ONLY.PAYSTACK_SECRET_KEY.test("sk_live_abc")).toBe(true);
    expect(SUPABASE_ONLY.PAYSTACK_SECRET_KEY.test("pk_live_abc")).toBe(false);
    expect(RETIRED_FROM_VERCEL).toContain("PAYSTACK_SECRET_KEY");
    expect(RETIRED_FROM_VERCEL).toContain("CRON_SECRET");
  });

  it("asks for each given value once, by its own name", () => {
    expect(new Set(GIVEN_KEYS).size).toBe(GIVEN_KEYS.length);
    expect(GIVEN_KEYS).toContain("GOOGLE_OAUTH_SECRET");
  });

  it("runs the site's functions next to the database", () => {
    const vercel = JSON.parse(
      readFileSync(join(ROOT, "vercel.json"), "utf8"),
    ) as { regions?: string[]; git?: { deploymentEnabled?: unknown } };
    expect(vercel.regions).toEqual([VERCEL_REGION]);
    // Vercel deploys main only: no preview builds on the live keys.
    expect(vercel.git?.deploymentEnabled).toEqual({ "*": false, main: true });
  });

  it("prefers the new API keys over the legacy ones", () => {
    expect(
      pickApiKeys([
        { name: "anon", type: "legacy", api_key: "anon" },
        { name: "service_role", type: "legacy", api_key: "service" },
        { name: "default", type: "publishable", api_key: "sb_publishable" },
        { name: "default", type: "secret", api_key: "sb_secret" },
      ]),
    ).toEqual({ publishableKey: "sb_publishable", secretKey: "sb_secret" });
    expect(
      pickApiKeys([
        { name: "anon", type: "legacy", api_key: "anon" },
        { name: "service_role", type: "legacy", api_key: "service" },
      ]),
    ).toEqual({ publishableKey: "anon", secretKey: "service" });
    expect(() => pickApiKeys([])).toThrow();
  });

  it("finds the Vercel record that serves Production", () => {
    const rows = [
      { id: "1", key: "HONEYPOT_SECRET", target: ["preview"] },
      { id: "2", key: "HONEYPOT_SECRET", target: ["production", "preview"] },
    ];
    expect(productionRow(rows, "HONEYPOT_SECRET")?.id).toBe("2");
    expect(productionRow(rows, "SESSION_SECRET")).toBeUndefined();
  });
});

describe("db:backup", () => {
  it("reaches the live database through its IPv4 pooler, no password in the address", () => {
    const url = new URL(backupDbUrl());
    expect(url.hostname).toBe(PROJECT.pooler);
    expect(url.port).toBe("5432");
    expect(url.username).toBe(`postgres.${PROJECT.supabaseRef}`);
    expect(url.password).toBe("");
  });

  it("names a backup by when it was taken, in UTC", () => {
    expect(backupStamp(new Date("2026-12-09T03:07:41Z"))).toBe(
      "2026-12-09-0307",
    );
  });
});
