/**
 * The help centre for schools (`app/help/*.mdx`) stays whole: every article
 * has the fields `help.ts` needs, one place in its section, a title and
 * description that fit a search result, no em dash, and every link to a
 * guide (in the articles, the dashboard's Help button and the index's
 * start list) lands on one that exists. The unit tests have no MDX plugin,
 * so the files are read from disk.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import {
  HELP_FOR_PAGE,
  HELP_PATH,
  HELP_SECTIONS,
  helpForSchoolPath,
  helpPath,
} from "./help-sections";
import { pageTitle } from "./site";

const DIR = join(process.cwd(), "app/help");

const articles = readdirSync(DIR)
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => {
    const text = readFileSync(join(DIR, file), "utf8");
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
    return {
      slug: file.replace(/\.mdx$/, ""),
      text,
      fm: parse(fm) as Record<string, unknown>,
    };
  });
const slugs = new Set(articles.map((a) => a.slug));

describe("help articles", () => {
  it("there are some", () => {
    expect(articles.length).toBeGreaterThan(20);
  });

  it.each(articles.map((a) => [a.slug, a]))("%s has its fields", (_, a) => {
    const { fm } = a;
    expect(typeof fm.title).toBe("string");
    expect(typeof fm.description).toBe("string");
    expect(HELP_SECTIONS.map((s) => s.id)).toContain(fm.section);
    expect(Number.isInteger(fm.order)).toBe(true);
    expect(["owner", "team"]).toContain(fm.role);
    expect(String(fm.updated)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(pageTitle(String(fm.title)).length).toBeLessThanOrEqual(60);
    expect(String(fm.description).length).toBeLessThanOrEqual(160);
    // A bare number in YAML (500) broke the prerender's meta keywords.
    for (const word of (fm.keywords as unknown[] | undefined) ?? []) {
      expect(typeof word, `keyword ${String(word)}`).toBe("string");
    }
  });

  it("each has its own place in its section", () => {
    const places = articles.map((a) => `${a.fm.section}:${a.fm.order}`);
    expect(new Set(places).size).toBe(places.length);
  });

  it("has no em dash (owner: they read as AI-written)", () => {
    for (const a of articles) expect(a.text, a.slug).not.toMatch(/—/);
  });

  it("never says what DriveRush keeps in numbers (owner, 2026-12-10)", () => {
    // The help centre is public: each school's deal is its own
    // conversation, so no guide gives the cut, its default or its range.
    // A school reads its own percentage on its dashboard and agreement.
    for (const a of articles.filter((x) => x.fm.section === "money")) {
      expect(a.text, a.slug).not.toMatch(/\d\s?%|\bper ?cent\b/i);
    }
  });

  it("links only to guides that exist", () => {
    for (const a of articles) {
      for (const [, slug] of a.text.matchAll(/\]\(\/help\/([a-z0-9-]+)/g)) {
        expect(slugs.has(slug!), `${a.slug} links to ${slug}`).toBe(true);
      }
    }
  });
});

describe("the dashboard's Help button", () => {
  it("names only guides that exist", () => {
    for (const [, slug] of HELP_FOR_PAGE) expect(slugs).toContain(slug);
  });

  it("opens the guide for the page on screen", () => {
    expect(helpForSchoolPath("/school/abc")).toBe(helpPath("the-dashboard"));
    expect(helpForSchoolPath("/school/abc/students")).toBe(
      helpPath("your-students-list"),
    );
    expect(helpForSchoolPath("/school/abc/students/add-many")).toBe(
      helpPath("add-many-students"),
    );
    expect(helpForSchoolPath("/school/abc/students/xyz/move")).toBe(
      helpPath("move-or-release-a-student"),
    );
    expect(helpForSchoolPath("/school/abc/students/xyz")).toBe(
      helpPath("follow-a-students-progress"),
    );
    expect(helpForSchoolPath("/school/abc/passes/bank")).toBe(
      helpPath("add-your-bank"),
    );
    expect(helpForSchoolPath("/school/abc/live/on")).toBe(
      helpPath("live-classes"),
    );
    expect(helpForSchoolPath("/school/abc/somewhere-new")).toBe(HELP_PATH);
  });
});

describe("the help centre's start list", () => {
  it("names only guides that exist", () => {
    const route = readFileSync(
      join(process.cwd(), "app/routes/help.tsx"),
      "utf8",
    );
    const start = /START_HERE = \[([\s\S]*?)\]/.exec(route)?.[1] ?? "";
    const named = [...start.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect(named.length).toBe(3);
    for (const slug of named) expect(slugs).toContain(slug);
  });
});
