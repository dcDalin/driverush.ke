import { describe, expect, it } from "vitest";

import { needsBuild } from "./netlify-ignore";

// Netlify hands the ignore command paths from the repository's root.
describe("needsBuild", () => {
  it("skips a push of docs, tests and database files only", () => {
    expect(
      needsBuild([
        "docs/deploying.md",
        "CLAUDE.md",
        "apps/web/e2e/specs/board.spec.ts",
        "apps/web/app/lib/robots.test.ts",
        "supabase/migrations/20261210000000_x.sql",
        "supabase/schemas/billing/tables.sql",
        "supabase/tests/database/x.test.sql",
        "supabase/functions/payments/index.ts",
      ]),
    ).toBe(false);
  });

  it("skips a push to the live classes app", () => {
    expect(
      needsBuild(["apps/live/app/root.tsx", "apps/live/wrangler.jsonc"]),
    ).toBe(false);
  });

  it("builds for anything the site is made from", () => {
    expect(needsBuild(["apps/web/app/root.tsx"])).toBe(true);
    expect(needsBuild(["apps/web/public/sw.js"])).toBe(true);
    expect(needsBuild(["apps/web/app/help/add-your-bank.mdx"])).toBe(true);
    expect(needsBuild(["supabase/functions/_shared/help-path.ts"])).toBe(true);
    expect(needsBuild(["package.json"])).toBe(true);
    expect(needsBuild(["apps/web/package.json"])).toBe(true);
    expect(needsBuild(["apps/web/netlify.toml"])).toBe(true);
    expect(needsBuild(["packages/ui/src/components/ui/button.tsx"])).toBe(true);
    expect(needsBuild(["packages/typescript-config/base.json"])).toBe(true);
    expect(needsBuild(["turbo.json"])).toBe(true);
    expect(needsBuild(["docs/x.md", "apps/web/vite.config.ts"])).toBe(true);
  });

  it("skips a push of tooling the build never reads", () => {
    expect(
      needsBuild([
        "eslint.config.js",
        "apps/web/eslint.config.js",
        "packages/eslint-config/react.js",
        "scripts/prepush.ts",
        "apps/web/scripts/production/setup.ts",
        "apps/web/scripts/emails.tsx",
        "apps/web/playwright.config.ts",
        "apps/web/vitest.config.ts",
        "vitest.config.ts",
        "tsconfig.json",
        ".prettierrc",
        ".gitignore",
        "apps/web/.env.example",
        "apps/web/marketing/outreach/x.png",
      ]),
    ).toBe(false);
  });

  it("builds when the build's own script changes", () => {
    expect(needsBuild(["apps/web/scripts/upload-sourcemaps.mjs"])).toBe(true);
    expect(needsBuild(["scripts/prepush.ts", "apps/web/tsconfig.json"])).toBe(
      true,
    );
    expect(needsBuild(["apps/web/react-router.config.ts"])).toBe(true);
    expect(needsBuild(["package-lock.json"])).toBe(true);
  });

  it("builds when it cannot tell", () => {
    expect(needsBuild([])).toBe(true);
  });
});
