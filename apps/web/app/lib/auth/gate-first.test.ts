/**
 * Every loader and action of a route that touches accounts starts with a
 * gate (thinkrush `gate-first.unit.test.ts`): `getRequestClient`,
 * `requireUser`, `requireStaff`, the wall's `readSignedIn` and
 * `sendSignedInOn`, or `signedInOf(context)` under the wall (its middleware
 * runs for every request that matches, a child's data request included). A
 * data request can run a child route's loader on its own, so no route may
 * rely on a parent's loader having checked.
 *
 * And the wall itself (owner, 2026-12-04: accounts are required): every
 * product page sits under `layouts/signed-in.tsx` in `routes.ts`, and the
 * marketing and SEO pages never do.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const ROUTES = path.resolve(__dirname, "../../routes");
const GATED =
  /^(school[-/]|console|pass|free-pass|api\/|layouts\/(console|school|signed-in)|account-|auth\/|auth-callback|welcome|profile|leaderboard|app-home)/;
/**
 * No session on purpose. The board's schools and the promotions: the same answer for everyone,
 * cached by the CDN. The visit check and the flash message: about this
 * request (its address, its toast cookie), never about an account.
 */
const PUBLIC = new Set([
  "api/board-schools.ts",
  // Today's public pass prices (owner, 2026-12-06), the same for everyone.
  "api/pass-offer.ts",
  "api/promos.ts",
  "api/visit.ts",
  "api/flash.ts",
]);
/**
 * No session, so a different gate first: a signature, checked before
 * anything is read or written.
 */
const SIGNED = new Map([
  // "Stop these emails": the signed link in the address says who, read
  // before anything else (`readStopLink`); it works signed out.
  ["account-notification-stop.tsx", /StopSchema\.safeParse/],
  // "Unsubscribe from all emails" (owner, 2026-12-21): the same.
  ["account-email-unsubscribe.tsx", /UnsubscribeSchema\.safeParse/],
]);
const GATES =
  /await (getRequestClient|requireUser|requireStaff|readSignedIn|sendSignedInOn)\(request|signedInOf\(context\)|const asked = normalizeUsername/;
/**
 * Account pages with nothing about anyone to read: where to go after (the
 * address only), or straight on to sign in.
 */
const NO_SESSION = new Set([
  "auth/forgot-password.tsx",
  "auth/reset-password.tsx",
  "auth/google.ts",
  "auth/sign-out.ts",
  "account-notification-stop.tsx",
  "account-email-unsubscribe.tsx",
]);

function files(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(path.join(dir, entry.name), `${prefix}${entry.name}/`)
      : [`${prefix}${entry.name}`],
  );
}

describe("gate first", () => {
  const gated = files(ROUTES).filter(
    (file) =>
      GATED.test(file) &&
      /\.tsx?$/.test(file) &&
      !/\.test\.tsx?$/.test(file) &&
      !PUBLIC.has(file),
  );

  it("finds the account routes", () => {
    expect(gated.length).toBeGreaterThanOrEqual(4);
  });

  for (const file of gated) {
    it(`${file}: every loader and action opens with a gate`, () => {
      const source = readFileSync(path.join(ROUTES, file), "utf8");
      const bodies = [
        ...source.matchAll(
          /export async function (loader|action)\([^)]*\)[^{]*\{([\s\S]*?)\n\}/g,
        ),
      ];
      for (const [, name, body] of bodies) {
        // A loader that only redirects or reads the address.
        if (NO_SESSION.has(file) && name === "loader") continue;
        // The first statement, however Prettier wrapped it.
        const first = body!
          .replace(/^\s*\/\/.*$/gm, "")
          .trim()
          .split(";")[0]!
          .replace(/\s+/g, " ")
          .replace(/\( /g, "(");
        expect(first, `${file} ${name}`).toMatch(SIGNED.get(file) ?? GATES);
      }
    });
  }
});

type RouteNode = {
  file: string;
  path?: string;
  index?: boolean;
  children?: RouteNode[];
};

/** Every route's full address, and whether the wall's layout is above it. */
function walk(
  nodes: readonly RouteNode[],
  base = "",
  walled = false,
): { path: string; walled: boolean }[] {
  return nodes.flatMap((node) => {
    const here = node.path ? `${base}/${node.path}`.replace(/\/+/g, "/") : base;
    const under = walled || node.file === "routes/layouts/signed-in.tsx";
    const self =
      node.path !== undefined || node.index
        ? [{ path: here || "/", walled: under }]
        : [];
    return [...self, ...walk(node.children ?? [], here, under)];
  });
}

describe("the sign-in wall (owner, 2026-12-04)", async () => {
  const { default: config } = await import("~/routes");
  const routes = walk(config as unknown as RouteNode[]);
  const walled = (path: string) => routes.find((r) => r.path === path)?.walled;

  it.each([
    "/home",
    "/model-town-board/play",
    "/model-town-board/levels",
    "/model-town-board/learn/:lesson",
    "/road-signs/pelican",
    "/road-signs/3d",
    "/theory",
    "/theory/drill",
    "/theory/:chapter/:lesson",
    "/learn",
    "/leaderboard",
    "/pass",
    "/free-pass/:inviteId",
    "/account/settings",
    "/account/schools",
    "/school",
    "/school/:schoolId",
    "/console",
  ])("%s needs an account", (path) => {
    expect(walled(path)).toBe(true);
  });

  it.each([
    "/",
    "/model-town-board",
    "/model-town-board/rules",
    "/road-signs",
    "/road-signs/:slug",
    "/guides",
    "/ntsa-test",
    "/driving-schools-kenya",
    "/blogs",
    "/blogs/:slug",
    "/about",
    "/privacy",
    "/terms",
    "/s",
    "/i/:code",
    "/sign-in",
    "/sign-up",
    "/welcome",
    "/:username",
    "/account/notifications/stop",
    "/account/notifications/unsubscribe",
  ])("%s stays open", (path) => {
    expect(walled(path)).toBe(false);
  });
});
