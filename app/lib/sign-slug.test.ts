import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { SIGN_PAGES, signPageBySlug } from "./road-sign-pages";
import { RENAMED_SIGN_SLUGS, signSlugs } from "./sign-slug";

describe("sign addresses", () => {
  it("names a sign by its name, with its code when the name is taken", () => {
    expect(
      signSlugs([
        { name: "Bend to the left", code: "1.1" },
        { name: "Route confirmatory sign", code: "1.14" },
        { name: "Route confirmatory sign", code: "1.15" },
      ]),
    ).toEqual([
      "bend-to-the-left",
      "route-confirmatory-sign",
      "route-confirmatory-sign-1-15",
    ]);
  });

  it("gives In and Out a real address, and keeps their old ones free", () => {
    const slugs = SIGN_PAGES.map((sign) => sign.slug);
    for (const [old, now] of Object.entries(RENAMED_SIGN_SLUGS)) {
      expect(slugs).toContain(now);
      expect(slugs).not.toContain(old);
    }
  });

  it("finds a renamed sign by its old address", () => {
    expect(signPageBySlug("in")?.slug).toBe("way-in-sign");
    expect(signPageBySlug("out")?.slug).toBe("way-out-sign");
  });

  it("every address is unique", () => {
    const slugs = SIGN_PAGES.map((sign) => sign.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  // A block or row drops a sign it cannot find, so a missing address leaves
  // a picture out without a word (it did: In and Out, 2026-12-13, until
  // signPageBySlug learned the old addresses).
  it("every sign an MDX page names is a sign", () => {
    const tag =
      /<(SignArt|SignRow|NameIt|ListenPick|SignSprint|TurnSign)\b[^>]*?\b(slug|slugs|signs)="([^"]+)"/g;
    const missing: string[] = [];
    for (const file of mdxFiles(path.resolve(__dirname, ".."))) {
      for (const [, , , list] of readFileSync(file, "utf8").matchAll(tag)) {
        for (const slug of list!.split(",").map((part) => part.trim())) {
          if (!signPageBySlug(slug)) {
            missing.push(`${path.relative(process.cwd(), file)}: ${slug}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

function mdxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return mdxFiles(full);
    return entry.name.endsWith(".mdx") ? [full] : [];
  });
}
