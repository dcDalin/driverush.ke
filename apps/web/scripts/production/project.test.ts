import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";

import { parseServerEnv, SERVER_KEYS } from "../../app/lib/env/schema";
import { TEST_ENV } from "../../test/support/test-env";
import {
  backupDbUrl,
  backupStamp,
  GENERATED,
  GENERATED_KEYS,
  type GeneratedKey,
  GIVEN_KEYS,
  type GivenKey,
  KEPT_ONLY,
  LOCAL_ONLY,
  pickApiKeys,
  productionValue,
  PROJECT,
  siteSettings,
  SUPABASE_ONLY,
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
  GOOGLE_OAUTH_CLIENT_ID: "id.apps.googleusercontent.com",
  GOOGLE_OAUTH_SECRET: "GOCSPX-x",
  POSTHOG_PROJECT_TOKEN: "phc_abc",
  GA_MEASUREMENT_ID: "G-ABC123",
  META_PIXEL_ID: "1234567890",
  TIKTOK_PIXEL_ID: "ABCDEFGHIJ12",
});

const VAPID_PUBLIC = TEST_ENV.VAPID_PUBLIC_KEY;

describe("the live site's settings", () => {
  it("gives the site every setting it reads, except local-only ones", () => {
    const env = siteSettings(given(), generated, SUPABASE, VAPID_PUBLIC);
    expect(Object.keys(env).sort()).toEqual(
      SERVER_KEYS.filter((key) => !LOCAL_ONLY.includes(key)).sort(),
    );
  });

  it("passes the site's own check", () => {
    expect(
      parseServerEnv({
        ...siteSettings(given(), generated, SUPABASE, VAPID_PUBLIC),
        NODE_ENV: "production",
      }).APP_ENV,
    ).toBe("production");
  });

  it("keeps Paystack's key in Supabase only", () => {
    const env = siteSettings(given(), generated, SUPABASE, VAPID_PUBLIC);
    expect(Object.keys(env).some((key) => key.startsWith("PAYSTACK"))).toBe(
      false,
    );
    expect(SUPABASE_ONLY.PAYSTACK_SECRET_KEY.test("sk_live_abc")).toBe(true);
    expect(SUPABASE_ONLY.PAYSTACK_SECRET_KEY.test("pk_live_abc")).toBe(false);
  });

  it("asks for each given value once, by its own name", () => {
    expect(new Set(GIVEN_KEYS).size).toBe(GIVEN_KEYS.length);
    expect(GIVEN_KEYS).toContain("GOOGLE_OAUTH_SECRET");
  });

  it("builds main only: no previews on the live keys", () => {
    const netlify = parse(readFileSync(join(ROOT, "netlify.toml"), "utf8")) as {
      context?: Record<string, { ignore?: string }>;
    };
    expect(netlify.context?.["deploy-preview"]?.ignore).toBe("exit 0");
    expect(netlify.context?.["branch-deploy"]?.ignore).toBe("exit 0");
  });

  it("serves prerendered pages at their own address, no trailing slash", () => {
    const netlify = parse(readFileSync(join(ROOT, "netlify.toml"), "utf8")) as {
      build?: { processing?: { html?: { pretty_urls?: boolean } } };
    };
    expect(netlify.build?.processing?.html?.pretty_urls).toBe(false);
  });

  it("keeps only files that never change where the browser keeps them a year", () => {
    const netlify = parse(readFileSync(join(ROOT, "netlify.toml"), "utf8")) as {
      headers?: { for: string; values: Record<string, string> }[];
    };
    const forever = (netlify.headers ?? [])
      .filter((rule) => rule.values["Cache-Control"]?.includes("immutable"))
      .map((rule) => rule.for)
      .sort();
    expect(forever).toEqual([
      "/assets/:file",
      "/assets/lesson/world/*",
      "/assets/road-signs/sounds/*",
      "/assets/theory-drill/sounds/*",
    ]);
    // The sounds are kept by name: every address the app plays them at
    // carries a version, so a clip made again is fetched again.
    const played = [
      "app/data/road-signs-pelican.json",
      "app/data/road-signs-3d.json",
      "app/data/theory-drill-clips.gen.json",
      "app/components/lesson/world3d/lab-signs.gen.ts",
    ].flatMap(
      (file) =>
        readFileSync(join(ROOT, file), "utf8").match(
          /\/assets\/road-signs\/sounds\/[^"?]+\.mp3[^"]*/g,
        ) ?? [],
    );
    expect(played.length).toBeGreaterThan(100);
    for (const src of played) expect(src, src).toMatch(/\?v=\d+$/);
    // `/assets/:file` is Vite's hashed output: nothing of `public/` may sit
    // there, or it would be kept a year under one name.
    const top = readdirSync(join(ROOT, "public/assets"), {
      withFileTypes: true,
    }).filter((entry) => !entry.isDirectory());
    expect(top.map((entry) => entry.name)).toEqual([]);
    const world = readdirSync(join(ROOT, "public/assets/lesson/world"), {
      recursive: true,
      withFileTypes: true,
    }).filter((entry) => entry.isFile());
    for (const file of world) {
      expect(file.name, file.name).toMatch(/\.[0-9a-f]{10}\.[A-Za-z0-9]+$/);
    }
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

  it("reads the value Netlify serves the production deploy", () => {
    const rows = [
      {
        key: "HONEYPOT_SECRET",
        values: [
          { context: "all", value: "every" },
          { context: "production", value: "live" },
        ],
      },
      { key: "SESSION_SECRET", values: [{ context: "all", value: "s" }] },
      { key: "VAPID_KEYS", is_secret: true, values: [{ context: "all" }] },
    ];
    expect(productionValue(rows, "HONEYPOT_SECRET")?.value).toBe("live");
    expect(productionValue(rows, "SESSION_SECRET")?.value).toBe("s");
    expect(productionValue(rows, "VAPID_KEYS")?.secret).toBe(true);
    expect(productionValue(rows, "GA_MEASUREMENT_ID")).toBeUndefined();
  });

  it("keeps what only setup reads off the function", () => {
    expect(KEPT_ONLY).toEqual(["NOTIFICATION_EMAILS_SECRET", "VAPID_KEYS"]);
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

describe("web push's VAPID pair", () => {
  it("is a P-256 pair whose public half the site accepts", async () => {
    const { makeVapidKeys, publicKeyOf } = await import("./vapid");
    const made = await makeVapidKeys();
    expect(publicKeyOf(made.keys)).toBe(made.publicKey);
    const env = siteSettings(given(), generated, SUPABASE, made.publicKey);
    expect(() =>
      parseServerEnv({ ...env, NODE_ENV: "production" }),
    ).not.toThrow();
    expect(JSON.parse(made.keys)).toMatchObject({
      publicKey: { kty: "EC", crv: "P-256" },
      privateKey: { kty: "EC", crv: "P-256" },
    });
  });
});
