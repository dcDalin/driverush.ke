/**
 * No switches (owner, 2026-11-25 for passes, 2026-12-05 for the rest: "we
 * shouldn't have boolean env variables"; local mimics production). Every
 * setting is a value in `app/lib/env/schema.ts`, required everywhere; none
 * turns a part of DriveRush on or off, and none is baked into a build as a
 * VITE_ variable (the browser reads the page's `window.ENV`). This fails if
 * a retired switch's name, or a new `VITE_` setting, comes back anywhere in
 * the app, the end-to-end specs, the scripts or the CI workflows. The one
 * VITE_ name kept is a fact about the build, not a setting: its release.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../../..");
/** Spelt in parts, so this file does not find itself. */
const V = ["VI", "TE_"].join("");
const RETIRED = ["PASSES", "THEORY", "AUTH_GOOGLE"].map((name) => V + name);
/** `VITE_…` anywhere but the build's release (`VITE_APP_VERSION`). */
const SETTING = new RegExp(`(?<![A-Z0-9_])${V}(?!APP_VERSION\\b)[A-Z_]+`);
const SKIP = new Set(["node_modules", ".react-router", "build", "dist"]);
const TEXT = /\.(ts|tsx|js|mjs|cjs|json|ya?ml|md|mdx|sh|sql|css|html)$/;

function files(dir: string): string[] {
  let out: string[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const info = statSync(path);
    if (info.isDirectory()) out = out.concat(files(path));
    else if (TEXT.test(name) && info.size < 2_000_000) out.push(path);
  }
  return out;
}

describe("switches and build-time settings", () => {
  const texts = ["app", "e2e", "scripts", "../../.github"]
    .flatMap((dir) => files(join(ROOT, dir)))
    .map((path) => ({
      path: relative(ROOT, path),
      text: readFileSync(path, "utf8"),
    }));

  it("the retired switches are gone", () => {
    const found = texts
      .filter(({ text }) => RETIRED.some((name) => text.includes(name)))
      .map(({ path }) => path);
    expect(found).toEqual([]);
  });

  it("no setting is baked into a build", () => {
    const found = texts
      .filter(({ text }) => SETTING.test(text))
      .map(({ path }) => path);
    expect(found).toEqual([]);
  });
});
