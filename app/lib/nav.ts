/**
 * The site's places, for the top bar and the phone's tab bar: which tab a
 * page belongs to, and the handle a route sets to change the site's chrome.
 * Which pages get the chrome at all is the route tree's call: the pages under
 * `routes/layouts/site-layout.tsx` in `routes.ts`.
 */
import { href } from "react-router";

/**
 * True if `href` represents the page the user is currently on.
 *
 * - Hrefs without a query string match by path. The path is considered active
 *   on its exact route _and_ on any descendant route, so `/blogs` lights up
 *   on `/blogs/:slug`, `/road-signs` on `/road-signs/pelican`, etc.
 * - Hrefs with a query string require an exact path + query match, so the
 *   item doesn't compete with an unfiltered item for the same path.
 * - The home href (`/`) only matches the exact root path so it doesn't claim
 *   every nested route.
 */
export function isNavLinkActive(
  href: string,
  pathname: string,
  search: string,
): boolean {
  const [hrefPath, hrefQuery] = href.split("?");

  if (hrefQuery !== undefined) {
    return pathname === hrefPath && search.replace(/^\?/, "") === hrefQuery;
  }

  if (hrefPath === "/") return pathname === "/";

  return pathname === hrefPath || pathname.startsWith(`${hrefPath}/`);
}

/**
 * The site's places: Home, Board, Signs, Theory, then the course map
 * (`/learn`, owner 2026-12-03: everything to study, free and with a pass, on
 * one page). The order is what learners and schools value most (the board
 * first, then the signs, then theory). Guides live under Theory (its tab
 * lights on a general reading page) and stay in the footer. The phone's tab
 * bar and the top bar's links are both built from this list, so they always
 * agree. Typed addresses (`href`): a route that moves or is renamed fails the
 * typecheck here.
 */
export const SITE_TABS = [
  { id: "home", label: "Home", href: href("/") },
  { id: "board", label: "Board", href: href("/model-town-board") },
  { id: "signs", label: "Signs", href: href("/road-signs") },
  { id: "theory", label: "Theory", href: href("/theory") },
  { id: "learn", label: "Learn", href: href("/learn") },
] as const;

export type SiteTabId = (typeof SITE_TABS)[number]["id"];

/**
 * Where Home goes (owner, 2026-12-05): a signed-in learner's own home,
 * `/home`, as a move inside the app; a guest's is the landing page, `/`
 * (`/home` is behind the sign-in wall).
 */
export function homeHref(signedIn: boolean): string {
  return signedIn ? href("/home") : href("/");
}

/** The site's tabs, Home going where `homeHref` says. */
export function siteTabs(signedIn = false): readonly {
  id: SiteTabId;
  label: string;
  href: string;
}[] {
  return SITE_TABS.map((tab) =>
    tab.id === "home" ? { ...tab, href: homeHref(signedIn) } : tab,
  );
}

/**
 * Reading pages that live under the Board's and the Signs' addresses: a
 * board guide belongs to the Board, a sign class to the Signs.
 */
const BOARD_GUIDE_PATHS = [
  "/model-town-board/diagram",
  "/model-town-board/lane-options",
  "/model-town-board/questions",
  "/model-town-board/roundabout",
  "/model-town-board/rules",
  "/model-town-board/parking",
];
const SIGN_GUIDE_PATHS = [
  "/road-signs/warning-signs",
  "/road-signs/mandatory-signs",
  "/road-signs/prohibitory-signs",
  "/road-signs/information-signs",
];

/** Which tab a page belongs to. `null` for pages outside all four. */
export function activeTab(pathname: string): SiteTabId | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/home") return "home";
  if (isNavLinkActive("/learn", path, "")) return "learn";
  // General reading pages belong to Theory (Guides live there); a course's
  // own guides to that course.
  if (isNavLinkActive("/theory", path, "")) return "theory";
  if (BOARD_GUIDE_PATHS.includes(path)) return "board";
  if (SIGN_GUIDE_PATHS.includes(path)) return "signs";
  if (isNavLinkActive("/model-town-board", path, "")) return "board";
  if (isNavLinkActive("/road-signs", path, "")) return "signs";
  if (
    [
      "/guides",
      "/ntsa-test",
      "/driving-schools-kenya",
      "/derevaprep-alternative",
      "/blogs",
      "/about",
      "/privacy",
      "/terms",
      "/credits",
    ].some((href) => isNavLinkActive(href, path, ""))
  ) {
    return "theory";
  }
  return null;
}

/**
 * What a route under the site's layout may set in its `handle` (read with
 * `useMatches`): `footer: false` leaves the footer off for it and the pages
 * under it.
 */
export type SiteHandle = { footer?: boolean };
