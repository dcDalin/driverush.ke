import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { AUTH_TEMPLATES, authTemplateHtml } from "./auth-templates.server";

describe("Supabase Auth email templates", () => {
  for (const name of AUTH_TEMPLATES) {
    it(`${name}.html is the built CodeEmail (run npm run emails:build)`, () => {
      const file = readFileSync(
        join(process.cwd(), "supabase/templates", `${name}.html`),
        "utf8",
      );
      expect(file).toBe(authTemplateHtml(name));
      expect(file).toContain("{{ .Token }}");
      expect(file).not.toContain("—");
    });
  }
});
