/**
 * robots.txt keeps crawlers off what only shows them a sign-in form (owner,
 * 2026-12-10): an SEO crawler loading `/forgot-password` and
 * `/sign-in?next=…` every few seconds was most of the site's server time on
 * Vercel (the host then). Every page behind the wall and every account page is closed; the
 * public, prerendered pages stay open. Both groups (everyone, and the AI
 * crawlers named on their own) carry the same rules.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { STATIC_PAGES } from "~/lib/sitemap-pages";

const ROBOTS = readFileSync(
  path.resolve(__dirname, "../../public/robots.txt"),
  "utf8",
);

type Group = { agents: string[]; allow: string[]; disallow: string[] };

function groups(text: string): Group[] {
  const out: Group[] = [];
  let current: Group | undefined;
  let lastWasAgent = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    const match = /^([A-Za-z-]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key = "", value = ""] = match;
    const field = key.toLowerCase();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [] };
        out.push(current);
      }
      current.agents.push(value);
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "allow") current.allow.push(value);
    if (field === "disallow") current.disallow.push(value);
  }
  return out;
}

/** Google's rule: the longest matching path wins, Allow on a tie. */
function allowed(group: Group, url: string): boolean {
  const longest = (rules: string[]) =>
    Math.max(
      -1,
      ...rules.filter((r) => url.startsWith(r)).map((r) => r.length),
    );
  return longest(group.allow) >= longest(group.disallow);
}

const CLOSED = [
  "/sign-in",
  "/sign-in?next=%2Fhome",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
  "/welcome",
  "/home",
  "/learn",
  "/theory",
  "/theory/1-the-road/1-lanes",
  "/model-town-board/play",
  "/model-town-board/levels",
  "/model-town-board/learn/roundabouts",
  "/road-signs/3d",
  "/road-signs/pelican",
  "/pass",
  "/school",
  "/console",
  "/account/settings",
  "/api/visit",
];

const OPEN = [
  "/",
  "/model-town-board",
  "/model-town-board/diagram",
  "/road-signs",
  "/road-signs/warning-signs",
  "/road-signs/information-signs",
  "/road-signs/stop",
  "/guides",
  "/ntsa-test",
  "/driving-schools-kenya",
  "/help",
  "/help/how-your-students-join",
  "/blogs",
  "/about",
];

describe("robots.txt", () => {
  const all = groups(ROBOTS);

  it("has the everyone group and the named AI crawlers' group", () => {
    expect(all.some((g) => g.agents.includes("*"))).toBe(true);
    expect(all.some((g) => g.agents.includes("ClaudeBot"))).toBe(true);
  });

  it.each(all.map((g) => [g.agents[0] ?? "", g] as const))(
    "%s: closes the wall and the account pages, keeps public pages open",
    (_agent, group) => {
      for (const url of CLOSED) expect(allowed(group, url), url).toBe(false);
      for (const url of OPEN) expect(allowed(group, url), url).toBe(true);
    },
  );

  it("no rule closes a public page by its prefix", () => {
    for (const group of all) {
      for (const rule of group.disallow) {
        const sample = OPEN.filter((url) => url.startsWith(rule));
        expect(sample, rule).toEqual([]);
      }
    }
  });

  it("the sitemap's fixed pages are all open", () => {
    expect(STATIC_PAGES.length).toBeGreaterThan(20);
    for (const group of all)
      for (const { path: url } of STATIC_PAGES)
        expect(allowed(group, url), url).toBe(true);
  });
});
