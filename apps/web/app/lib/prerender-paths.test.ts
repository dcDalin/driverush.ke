import { readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { blogPaths, isPrerendered, prerenderPaths } from "./prerender-paths";
import { SIGN_PAGES, signPagePath } from "./road-sign-pages";

const ROOT = process.cwd();

describe("prerenderPaths", () => {
  const paths = prerenderPaths(
    [
      "/",
      "/road-signs",
      "/model-town-board",
      "/model-town-board/play",
      "/school",
      "/pass",
      "/pass/done",
      "/leaderboard",
      "/account/invites",
      "/i/abc123",
      "/console",
      "/console/payments",
      "/auth/callback",
      "/s",
      "/tools/og",
      "/api/board-schools",
      "/driving-schools-kenya",
      "/practice",
      "/tiktok",
      "/blogs/ntsa-test-prep-kenya",
      "/sitemap.xml",
      "/llms.txt",
    ],
    ROOT,
  );

  it("builds every sign's page and every post the app has", () => {
    for (const sign of SIGN_PAGES) expect(paths).toContain(signPagePath(sign));
    // The unit tests have no MDX plugin, so the posts are counted by file.
    const posts = readdirSync(`${ROOT}/app/blogs`).filter((f) =>
      f.endsWith(".mdx"),
    );
    expect(blogPaths(ROOT)).toHaveLength(posts.length);
    for (const path of blogPaths(ROOT)) expect(paths).toContain(path);
    expect(paths).toContain("/blogs/learning-to-drive-in-kenya");
  });

  it("keeps the public static pages", () => {
    for (const path of ["/", "/road-signs", "/model-town-board"]) {
      expect(paths).toContain(path);
    }
  });

  it("renders the sitemap and llms.txt on request: they list the schools fully set up (owner, 2026-12-16)", () => {
    expect(isPrerendered("/sitemap.xml")).toBe(false);
    expect(isPrerendered("/llms.txt")).toBe(false);
  });

  it("never builds a page behind the sign-in wall or an account page (owner, 2026-12-04)", () => {
    for (const path of [
      "/home",
      "/learn",
      "/welcome",
      "/sign-in",
      "/sign-up",
      "/sign-up/confirm",
      "/forgot-password",
      "/reset-password",
      "/model-town-board/play",
      "/model-town-board/levels",
      "/model-town-board/learn/lanes",
      "/road-signs/pelican",
      "/road-signs/3d",
    ]) {
      expect(isPrerendered(path)).toBe(false);
    }
    expect(paths).not.toContain("/model-town-board/play");
    // A sign's page is public: only the two trainers are behind the wall.
    expect(isPrerendered("/road-signs/stop")).toBe(true);
  });

  it("never builds a page about one person, a school's data, the tools or the API", () => {
    for (const path of [
      "/school",
      "/school/abc",
      "/pass",
      "/pass/done",
      "/console",
      "/console/payments",
      "/auth/callback",
      "/s",
      "/tools/og",
      "/api/board-schools",
      "/driving-schools-kenya",
      "/driving-schools-kenya/petanns",
      "/practice",
      "/tiktok",
      "/blogs/ntsa-test-prep-kenya",
      // Behind the wall, and read from the phone's progress.
      "/theory",
      "/theory/reading-the-road/stop-or-give-way",
    ]) {
      expect(isPrerendered(path)).toBe(false);
      expect(paths).not.toContain(path);
    }
  });

  it("does not catch pages that only start with a private word", () => {
    expect(isPrerendered("/schools-guide")).toBe(true);
    expect(isPrerendered("/passing-tips")).toBe(true);
    expect(isPrerendered("/theory-of-driving")).toBe(true);
  });
});
