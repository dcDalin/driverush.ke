import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { parseServerEnv, SERVER_KEYS } from "../../app/lib/env/schema";
import {
  authOverrides,
  GENERATED,
  GENERATED_KEYS,
  type GeneratedKey,
  GIVEN_KEYS,
  type GivenKey,
  LOCAL_ONLY,
  pickApiKeys,
  productionRow,
  PROJECT,
  siteSettings,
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
const given = (paystack: string): Record<GivenKey, string> => ({
  PAYSTACK_SECRET_KEY: paystack,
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
    const env = siteSettings(given("sk_test_1"), generated, SUPABASE);
    expect(Object.keys(env).sort()).toEqual(
      SERVER_KEYS.filter((key) => !LOCAL_ONLY.includes(key)).sort(),
    );
  });

  it("passes the site's own check, on Paystack's test key or the live one", () => {
    for (const key of ["sk_test_1", "sk_live_1"])
      expect(
        parseServerEnv({
          ...siteSettings(given(key), generated, SUPABASE),
          NODE_ENV: "production",
        }).APP_ENV,
      ).toBe("production");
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
      { id: "1", key: "CRON_SECRET", target: ["preview"] },
      { id: "2", key: "CRON_SECRET", target: ["production", "preview"] },
    ];
    expect(productionRow(rows, "CRON_SECRET")?.id).toBe("2");
    expect(productionRow(rows, "SESSION_SECRET")).toBeUndefined();
  });

  it("keeps Auth's live settings and secrets out of the committed config", () => {
    const config = readFileSync(join(ROOT, "supabase/config.toml"), "utf8");
    // Supabase's GitHub integration would push these on every merge.
    expect(config).not.toMatch(/^\[remotes\./m);
    expect(config).not.toMatch(/^\[edge_runtime\.secrets\]/m);
    const live = authOverrides();
    expect(live).toContain(`project_id = "${PROJECT.supabaseRef}"`);
    expect(live).toContain(`site_url = "${PROJECT.origin}"`);
    expect(live).toContain('pass = "env(RESEND_SMTP_PASSWORD)"');
    expect(live).not.toMatch(/re_[A-Za-z0-9]/);
  });
});
