import { describe, expect, it } from "vitest";

import { needsBuild } from "./netlify-ignore";

describe("needsBuild", () => {
  it("skips a push of docs, tests and database files only", () => {
    expect(
      needsBuild([
        "docs/deploying.md",
        "CLAUDE.md",
        "e2e/specs/board.spec.ts",
        "app/lib/robots.test.ts",
        "supabase/migrations/20261210000000_x.sql",
        "supabase/schemas/billing/tables.sql",
        "supabase/tests/database/x.test.sql",
        "supabase/functions/payments/index.ts",
      ]),
    ).toBe(false);
  });

  it("builds for anything the site is made from", () => {
    expect(needsBuild(["app/root.tsx"])).toBe(true);
    expect(needsBuild(["public/sw.js"])).toBe(true);
    expect(needsBuild(["app/help/add-your-bank.mdx"])).toBe(true);
    expect(needsBuild(["supabase/functions/_shared/help-path.ts"])).toBe(true);
    expect(needsBuild(["package.json"])).toBe(true);
    expect(needsBuild(["netlify.toml"])).toBe(true);
    expect(needsBuild(["docs/x.md", "vite.config.ts"])).toBe(true);
  });

  it("skips a push of tooling the build never reads", () => {
    expect(
      needsBuild([
        "eslint.config.js",
        "scripts/prepush.ts",
        "scripts/production/setup.ts",
        "scripts/emails.tsx",
        "playwright.config.ts",
        "vitest.config.ts",
        ".prettierrc",
        ".gitignore",
        ".env.example",
        "marketing/outreach/x.png",
      ]),
    ).toBe(false);
  });

  it("builds when the build's own script changes", () => {
    expect(needsBuild(["scripts/upload-sourcemaps.mjs"])).toBe(true);
    expect(needsBuild(["scripts/prepush.ts", "tsconfig.json"])).toBe(true);
    expect(needsBuild(["react-router.config.ts"])).toBe(true);
    expect(needsBuild(["package-lock.json"])).toBe(true);
  });

  it("builds when it cannot tell", () => {
    expect(needsBuild([])).toBe(true);
  });
});
