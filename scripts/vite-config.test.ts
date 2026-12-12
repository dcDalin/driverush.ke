/**
 * The build's settings that only show on Vercel (2026-12-12).
 *
 * - Every server bundle is built with the dependencies bundled in
 *   (`SERVER_BUNDLE` in `vite.config.ts`): React Router builds Vercel's
 *   server bundles from `environments.ssr`, never from the top-level `ssr`,
 *   which left three.js and the rest in node_modules on Vercel only (a
 *   slower cold start, and a build whose first prerendered page timed out).
 *   `npm run cold-start:budget` measures the local build, which never saw it.
 * - Vercel's ignore step runs a file that exists: it named a `.mjs` that
 *   was never there, so every push was built.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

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

describe("Vercel's ignore step", () => {
  it("runs a script that exists", () => {
    const vercel = JSON.parse(
      readFileSync(path.join(ROOT, "vercel.json"), "utf8"),
    ) as { ignoreCommand?: string };
    const script = /^node (\S+)$/.exec(vercel.ignoreCommand ?? "")?.[1];
    expect(script).toBeDefined();
    expect(existsSync(path.join(ROOT, script ?? ""))).toBe(true);
  });
});
