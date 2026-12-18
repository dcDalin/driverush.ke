/**
 * The build's settings that only show on the host (2026-12-12).
 *
 * - The server bundle is built with the dependencies bundled in
 *   (`SERVER_BUNDLE` in `vite.config.ts`): React Router builds it from
 *   `environments.ssr`, never from the top-level `ssr`, which left three.js
 *   and the rest in node_modules on the host (a slower cold start, and a
 *   build whose first prerendered page timed out).
 * - The host's ignore step runs a file that exists: one named a `.mjs` that
 *   was never there built every push.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "smol-toml";
import type { UserConfig } from "vite";
import { describe, expect, it } from "vitest";

import viteConfig from "../vite.config";

const ROOT = path.join(__dirname, "..");

const configFor = (command: "build" | "serve") =>
  (
    viteConfig as unknown as (env: {
      command: "build" | "serve";
      mode: string;
    }) => UserConfig
  )({ command, mode: "production" });

describe("the server build", () => {
  it("bundles every dependency into each server bundle (environments.ssr)", () => {
    const config = configFor("build");
    const resolve = config.environments?.ssr?.resolve;
    expect(resolve?.noExternal).toBe(true);
    expect(resolve?.external).toEqual(
      expect.arrayContaining(["react", "react-dom", "react-router", "sharp"]),
    );
    // The top-level `ssr` reaches only Vite's own `ssr` environment.
    expect(config.ssr).toBeUndefined();
  });

  it("leaves the dev server alone (its module runner cannot bundle CommonJS)", () => {
    expect(configFor("serve").environments?.ssr).toBeUndefined();
  });
});

describe("Netlify's ignore step", () => {
  // Netlify runs it from the base directory, the repository's root.
  it("runs a script that exists", () => {
    const netlify = parse(
      readFileSync(path.join(ROOT, "netlify.toml"), "utf8"),
    ) as { build?: { ignore?: string } };
    const script = /^node (\S+)$/.exec(netlify.build?.ignore ?? "")?.[1];
    expect(script).toBeDefined();
    expect(existsSync(path.join(ROOT, "../..", script ?? ""))).toBe(true);
  });
});
