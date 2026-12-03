/**
 * Top-nav helpers. The site has two `SiteNav` components today (home.tsx and
 * blogs.tsx) and both need the same "is this link the current page?" logic,
 * so the rule lives here.
 */
import { href } from "react-router";

import { theoryOn } from "~/lib/lesson/theory-flag";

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
 * The site's places: four, then the course map (`/learn`, owner 2026-12-03:
 * everything to study, free and with a pass, on one page). The phone's tab
 * bar and the top bar's links are both
 * built from this list, so they always agree. Typed addresses (`href`): a
 * route that moves or is renamed fails the typecheck here.
 */
export const SITE_TABS = [
  { id: "home", label: "Home", href: href("/") },
  { id: "board", label: "Board", href: href("/model-town-board") },
  { id: "signs", label: "Signs", href: href("/road-signs") },
  { id: "guides", label: "Guides", href: href("/guides") },
  { id: "learn", label: "Learn", href: href("/learn") },
] as const;

/**
 * With theory on (`VITE_THEORY`): Home, Board, Signs, Theory, then Learn
 * (the map of all three). The order is
 * what learners and schools value most (owner, 2026-12-03: the board first,
 * then the signs, then theory). Guides move under Theory (its tab lights on
 * a general reading page) and stay in the footer.
 */
export const THEORY_TABS = [
  { id: "home", label: "Home", href: href("/") },
  { id: "board", label: "Board", href: href("/model-town-board") },
  { id: "signs", label: "Signs", href: href("/road-signs") },
  { id: "theory", label: "Theory", href: href("/theory") },
  { id: "learn", label: "Learn", href: href("/learn") },
] as const;

export type SiteTabId =
  (typeof SITE_TABS)[number]["id"] | (typeof THEORY_TABS)[number]["id"];

/** The tabs this build shows. */
export function siteTabs(
  theory: boolean = theoryOn(),
): readonly { id: SiteTabId; label: string; href: string }[] {
  return theory ? THEORY_TABS : SITE_TABS;
}

/**
 * Reading pages that live under the Board's and the Signs' addresses. With
 * a Guides tab (theory off) a learner reading one is in Guides, which is
 * where its link is. With theory on there is no Guides tab, and a board
 * guide belongs to the Board, a sign class to the Signs.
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
];

/** Which tab a page belongs to. `null` for pages outside all four. */
export function activeTab(
  pathname: string,
  theory: boolean = theoryOn(),
): SiteTabId | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return "home";
  if (isNavLinkActive("/learn", path, "")) return "learn";
  // With theory on, general reading pages belong to Theory (Guides live
  // there); a course's own guides to that course.
  const reading: SiteTabId = theory ? "theory" : "guides";
  if (theory && isNavLinkActive("/theory", path, "")) return "theory";
  if (BOARD_GUIDE_PATHS.includes(path)) return theory ? "board" : "guides";
  if (SIGN_GUIDE_PATHS.includes(path)) return theory ? "signs" : "guides";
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
      "/credits",
    ].some((href) => isNavLinkActive(href, path, ""))
  ) {
    return reading;
  }
  return null;
}

/**
 * The game fills the screen; the internal tools, the console and a school's
 * dashboard have their own chrome (a menu button on a phone). `/school`
 * alone, the list of someone's schools, is a page of the site.
 */
export function tabBarHidden(pathname: string): boolean {
  return (
    isNavLinkActive("/model-town-board/play", pathname, "") ||
    isNavLinkActive("/tools", pathname, "") ||
    isNavLinkActive("/console", pathname, "") ||
    /^\/school\/[^/]+/.test(pathname) ||
    // A theory lesson's player (and a review's) has its own bar at the bottom.
    /^\/theory\/[^/]+\/[^/]+/.test(pathname) ||
    /^\/theory\/(review|mistakes)\/?$/.test(pathname)
  );
}
