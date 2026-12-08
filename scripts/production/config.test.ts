/**
 * supabase/config.toml goes live on every push to main (owner, 2026-12-08:
 * git is the source of truth): Supabase's GitHub integration applies its
 * db, api, auth and storage sections to the live project, with the
 * `[remotes.production]` block on top. Everything above the block is the
 * local stack's, so this reads the file the way the integration does and
 * fails before a push could send a local value live (another project's
 * first such push reset its site URL, redirects and providers).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";

import { authSecrets, PROJECT } from "./project";

type Table = { [key: string]: unknown };

const ROOT = join(import.meta.dirname, "../..");
const TEXT = readFileSync(join(ROOT, "supabase/config.toml"), "utf8");
const CONFIG = parse(TEXT) as Table;
/** What the integration applies to the live project. */
const SYNCED = ["db", "api", "auth", "storage", "experimental"] as const;

const isTable = (v: unknown): v is Table =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** `over` on top of `base`, table by table (arrays and values replace). */
function merge(base: Table, over: Table): Table {
  const out: Table = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const was = out[key];
    out[key] = isTable(was) && isTable(value) ? merge(was, value) : value;
  }
  return out;
}

/** Every string in a table, with its dotted path. */
function strings(table: Table, path = ""): [string, string][] {
  return Object.entries(table).flatMap(([key, value]) => {
    const at = path ? `${path}.${key}` : key;
    if (typeof value === "string") return [[at, value]] as [string, string][];
    if (Array.isArray(value))
      return value
        .filter((v): v is string => typeof v === "string")
        .map((v) => [at, v] as [string, string]);
    return isTable(value) ? strings(value, at) : [];
  });
}

const remotes = (CONFIG.remotes ?? {}) as Table;
const production = (remotes.production ?? {}) as Table;
const live = merge(
  Object.fromEntries(SYNCED.map((key) => [key, CONFIG[key] ?? {}])),
  Object.fromEntries(SYNCED.map((key) => [key, production[key] ?? {}])),
);
const auth = live.auth as Table;
const email = auth.email as Table;
const smtp = email.smtp as Table;
const google = (auth.external as Table).google as Table;

describe("the live project's config, as the integration applies it", () => {
  it("names the live project, the only remote", () => {
    expect(Object.keys(remotes)).toEqual(["production"]);
    expect(production.project_id).toBe(PROJECT.supabaseRef);
  });

  it("sends nothing of the local stack live", () => {
    const local = strings(live).filter(([, value]) =>
      /localhost|127\.0\.0\.1|:5473\d|:5472\d/.test(value),
    );
    expect(local).toEqual([]);
  });

  it("keeps the site, its redirects and one code email a minute", () => {
    expect(auth.site_url).toBe(PROJECT.origin);
    for (const url of auth.additional_redirect_urls as string[])
      expect(url).toMatch(/^https:\/\/(www\.)?driverush\.ke\//);
    expect(email.max_frequency).toBe("60s");
    expect(email.enable_confirmations).toBe(true);
  });

  it("sends codes through Resend and signs in with Google, nonce checked", () => {
    expect(smtp).toMatchObject({
      enabled: true,
      host: "smtp.resend.com",
      pass: "env(RESEND_SMTP_PASSWORD)",
    });
    expect(google).toMatchObject({
      enabled: true,
      client_id: "env(GOOGLE_OAUTH_CLIENT_ID)",
      secret: "env(GOOGLE_OAUTH_SECRET)",
      skip_nonce_check: false,
    });
  });

  it("reads only secrets setup sets, and holds none itself", () => {
    const set = Object.keys(
      authSecrets({
        RESEND_API_KEY: "x",
        GOOGLE_OAUTH_CLIENT_ID: "x",
        GOOGLE_OAUTH_SECRET: "x",
      }),
    );
    const read = strings(production).flatMap(([, value]) =>
      [...value.matchAll(/env\((\w+)\)/g)].map((m) => m[1]),
    );
    expect(read.length).toBeGreaterThan(0);
    for (const name of read) expect(set).toContain(name);
    // A Resend key, a Google client secret, a Paystack key.
    expect(TEXT).not.toMatch(/\bre_[A-Za-z0-9]{8}|GOCSPX-|sk_(live|test)_/);
    // The integration would push these to the live functions.
    expect(TEXT).not.toMatch(/^\[edge_runtime\.secrets\]/m);
  });
});
