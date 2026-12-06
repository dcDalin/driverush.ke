import type { RouteConfigEntry } from "@react-router/dev/routes";
import { describe, expect, it } from "vitest";

import routes from "./routes";

const SITE = "routes/layouts/site-layout.tsx";
const ACCOUNT = "routes/layouts/account-layout.tsx";

/** Every address in the tree, with the layout files above it. */
function addresses(
  entries: readonly RouteConfigEntry[],
  base = "",
  above: string[] = [],
): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const entry of entries) {
    const path = entry.path ? `${base}/${entry.path}` : base;
    const chain = entry.children ? [...above, entry.file] : above;
    if (entry.index || (entry.path && !entry.children?.length)) {
      found.set(path || "/", above);
    }
    if (entry.children) {
      for (const [p, c] of addresses(entry.children, path, chain)) {
        found.set(p, c);
      }
    }
  }
  return found;
}

const tree = addresses(routes);
const under = (path: string) => tree.get(path) ?? [];

describe("which pages get the site's chrome (top bar, footer, tab bar)", () => {
  it.each([
    "/",
    "/model-town-board",
    "/model-town-board/levels",
    "/road-signs/pelican",
    "/guides",
    "/blogs/:slug",
    "/s",
    "/school",
    "/pass",
    "/theory",
    "/learn",
    "/leaderboard",
    "/credits",
    "/account/notifications",
  ])("%s is under the site's layout", (path) => {
    expect(under(path)).toContain(SITE);
  });

  it.each([
    "/model-town-board/play",
    // A theory lesson, a review and a road test have their own bottom bar.
    "/theory/:chapter/:lesson",
    "/theory/review",
    "/theory/:chapter/road-test",
    "/console",
    "/school/:schoolId",
    "/tools",
    "/auth/callback",
    "/i/:code",
  ])("%s has its own chrome or none", (path) => {
    expect(tree.has(path)).toBe(true);
    expect(under(path)).not.toContain(SITE);
  });

  it("keeps the pages about one person private and without the footer", () => {
    for (const path of [
      "/pass",
      "/pass/done",
      "/account/schools",
      "/account/notifications",
      "/account/settings",
      "/account/invites",
      "/leaderboard",
      "/school",
    ]) {
      expect(under(path)).toContain(ACCOUNT);
    }
    expect(under("/guides")).not.toContain(ACCOUNT);
  });
});

describe("the authoring tools", () => {
  it("sit under the gate that closes them in production", () => {
    const tools = [...tree].filter(([path]) => /^\/tools(\/|$)/.test(path));
    expect(tools.length).toBeGreaterThan(10);
    for (const [path, above] of tools) {
      expect([path, above[0]]).toEqual([path, "routes/layouts/tools-gate.tsx"]);
    }
  });
});
