import { describe, expect, it } from "vitest";

import { isDocsOnly } from "./push-scope";

describe("isDocsOnly", () => {
  it("is docs only for files under docs/ and Markdown anywhere", () => {
    expect(isDocsOnly(["docs/live/status.md"])).toBe(true);
    expect(
      isDocsOnly(["docs/README.md", "CLAUDE.md", "apps/web/seed/README.md"]),
    ).toBe(true);
    expect(isDocsOnly(["docs/live/diagram.svg"])).toBe(true);
  });

  it("is not docs only when any code changes", () => {
    expect(isDocsOnly(["docs/live/status.md", "scripts/prepush.ts"])).toBe(
      false,
    );
    expect(isDocsOnly(["package.json"])).toBe(false);
  });

  it("counts MDX as code: lessons and help guides are built", () => {
    expect(isDocsOnly(["apps/web/app/help/add-a-student.mdx"])).toBe(false);
    expect(isDocsOnly(["apps/web/app/content/theory/1-1.mdx"])).toBe(false);
  });

  it("is not docs only when nothing is known", () => {
    expect(isDocsOnly([])).toBe(false);
  });
});
