import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  AUTH_CODE_TEMPLATES,
  AUTH_NOTICE_TEMPLATES,
  authTemplateHtml,
} from "./auth-templates.server";

function built(name: string) {
  return readFileSync(
    join(process.cwd(), "../../supabase/templates", `${name}.html`),
    "utf8",
  );
}

describe("Supabase Auth email templates", () => {
  for (const name of AUTH_CODE_TEMPLATES) {
    it(`${name}.html is the built CodeEmail (run npm run emails:build)`, () => {
      const file = built(name);
      expect(file).toBe(authTemplateHtml(name));
      expect(file).toContain("{{ .Token }}");
      expect(file).not.toContain("—");
    });
  }

  for (const name of AUTH_NOTICE_TEMPLATES) {
    it(`${name}.html is the built NoticeEmail (run npm run emails:build)`, () => {
      const file = built(name);
      expect(file).toBe(authTemplateHtml(name));
      expect(file).toContain("{{ .SiteURL }}/forgot-password");
      expect(file).not.toContain("—");
    });
  }
});
