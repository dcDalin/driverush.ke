/**
 * The paywall has no launch switch (owner, 2026-12-03: a build-time switch
 * "introduces a point of failure"; seeds and real sign-ins stand in for the
 * real world). It is on wherever accounts are (`paywallOn`). This fails if
 * the old switch's name comes back anywhere in the app, the end-to-end
 * specs, the scripts or the CI workflows.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../../..");
/** Spelt in two parts, so this file does not find itself. */
const SWITCH = ["VITE", "PASSES"].join("_");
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

describe("the paywall's launch switch", () => {
  it("is gone from the app, the specs, the scripts and CI", () => {
    const found = ["app", "e2e", "scripts", ".github"]
      .flatMap((dir) => files(join(ROOT, dir)))
      .filter((path) => readFileSync(path, "utf8").includes(SWITCH))
      .map((path) => relative(ROOT, path));
    expect(found).toEqual([]);
  });
});
