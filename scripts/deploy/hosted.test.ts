import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { parseServerEnv, SERVER_KEYS } from "../../app/lib/env/schema";
import {
  appEnvFor,
  GENERATED,
  GENERATED_KEYS,
  type GeneratedKey,
  HOSTED,
  LOCAL_ONLY,
  missingGiven,
  onStagingProject,
  pickApiKeys,
  sessionPoolerUrl,
  VERCEL_REGION,
  vercelRowFor,
} from "./hosted";

const ROOT = join(import.meta.dirname, "../..");

const SUPABASE = {
  url: "https://nozbnmicjigmjnxrtntb.supabase.co",
  publishableKey: "sb_publishable_x",
  serviceRoleKey: "sb_secret_x",
};
const generated = Object.fromEntries(
  GENERATED_KEYS.map((key) => [key, "g".repeat(GENERATED[key])]),
) as Record<GeneratedKey, string>;
const given = (paystack: string) => ({
  PAYSTACK_SECRET_KEY: paystack,
  RESEND_API_KEY: "re_abc",
  POSTHOG_PROJECT_TOKEN: "phc_abc",
  GA_MEASUREMENT_ID: "G-ABC123",
  META_PIXEL_ID: "1234567890",
  TIKTOK_PIXEL_ID: "ABCDEFGHIJ12",
});

describe("the hosted deploy's settings", () => {
  it("gives the site every setting it reads, except local-only ones", () => {
    const env = appEnvFor("staging", given("sk_test_1"), SUPABASE, generated);
    expect(Object.keys(env).sort()).toEqual(
      SERVER_KEYS.filter((key) => !LOCAL_ONLY.includes(key)).sort(),
    );
  });

  it("passes the site's own check on staging and production", () => {
    expect(() =>
      parseServerEnv({
        ...appEnvFor("staging", given("sk_test_1"), SUPABASE, generated),
        NODE_ENV: "production",
      }),
    ).not.toThrow();
    expect(() =>
      parseServerEnv({
        ...appEnvFor("production", given("sk_live_1"), SUPABASE, generated),
        NODE_ENV: "production",
      }),
    ).not.toThrow();
    // A live key on staging is refused before anything is deployed.
    expect(() =>
      parseServerEnv({
        ...appEnvFor("staging", given("sk_live_1"), SUPABASE, generated),
        NODE_ENV: "production",
      }),
    ).toThrow(/sk_live_/);
  });

  it("names what is still to give", () => {
    expect(
      missingGiven({ A: "x", B: " ", C: undefined }, ["A", "B", "C"]),
    ).toEqual(["B", "C"]);
  });

  it("keeps staging and production on their own projects", () => {
    expect(HOSTED.staging.supabaseRef).not.toBe(HOSTED.production.supabaseRef);
    const remotes = readFileSync(join(ROOT, "supabase/remotes.toml"), "utf8");
    expect(remotes).toContain(
      `[remotes.staging]\nproject_id = "${HOSTED.staging.supabaseRef}"`,
    );
    expect(remotes).toContain(
      `[remotes.production]\nproject_id = "${HOSTED.production.supabaseRef}"`,
    );
  });

  it("lets the staging seed reach only the staging project", () => {
    const api = (ref: string) => `https://${ref}.supabase.co`;
    const pooler = (ref: string) =>
      `postgresql://postgres.${ref}:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`;
    const direct = (ref: string) =>
      `postgresql://postgres:pw@db.${ref}.supabase.co:5432/postgres`;
    const staging = HOSTED.staging.supabaseRef;
    const production = HOSTED.production.supabaseRef;

    expect(onStagingProject(api(staging), pooler(staging))).toBe(true);
    expect(onStagingProject(api(staging), direct(staging))).toBe(true);
    expect(onStagingProject(api(production), pooler(production))).toBe(false);
    expect(onStagingProject(api(staging), pooler(production))).toBe(false);
    expect(onStagingProject(api(production), direct(staging))).toBe(false);
    expect(
      onStagingProject(
        "http://127.0.0.1:54721",
        "postgresql://postgres:postgres@127.0.0.1:54722/postgres",
      ),
    ).toBe(false);
    expect(onStagingProject("not a url", pooler(staging))).toBe(false);
  });

  it("runs the site's functions next to the database", () => {
    const vercel = JSON.parse(
      readFileSync(join(ROOT, "vercel.json"), "utf8"),
    ) as { regions?: string[] };
    expect(vercel.regions).toEqual([VERCEL_REGION]);
  });

  it("prefers the new API keys over the legacy ones", () => {
    expect(
      pickApiKeys([
        { name: "anon", type: "legacy", api_key: "anon" },
        { name: "service_role", type: "legacy", api_key: "service" },
        { name: "default", type: "publishable", api_key: "sb_publishable" },
        { name: "default", type: "secret", api_key: "sb_secret" },
      ]),
    ).toEqual({
      publishableKey: "sb_publishable",
      serviceRoleKey: "sb_secret",
    });
    expect(
      pickApiKeys([
        { name: "anon", type: "legacy", api_key: "anon" },
        { name: "service_role", type: "legacy", api_key: "service" },
      ]),
    ).toEqual({ publishableKey: "anon", serviceRoleKey: "service" });
    expect(() => pickApiKeys([])).toThrow();
  });

  it("connects through the session pooler, password escaped", () => {
    expect(
      sessionPoolerUrl(
        [
          {
            database_type: "PRIMARY",
            db_user: "postgres.ref",
            db_host: "aws-0-eu-west-1.pooler.supabase.com",
            db_name: "postgres",
          },
        ],
        "p@ss/word",
      ),
    ).toBe(
      "postgresql://postgres.ref:p%40ss%2Fword@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
    );
  });

  it("finds the Vercel record that serves each environment", () => {
    const rows = [
      { id: "1", key: "CRON_SECRET", target: ["preview"] },
      {
        id: "2",
        key: "CRON_SECRET",
        target: ["preview"],
        gitBranch: "staging",
      },
      { id: "3", key: "CRON_SECRET", target: ["production"] },
    ];
    expect(vercelRowFor(rows, "CRON_SECRET", "staging")?.id).toBe("2");
    expect(vercelRowFor(rows, "CRON_SECRET", "production")?.id).toBe("3");
    expect(vercelRowFor(rows, "SESSION_SECRET", "staging")).toBeUndefined();
  });
});
