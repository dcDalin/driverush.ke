/**
 * Keeps an app that stays open on the newest deploy. A full page load is
 * always fresh (the service worker asks the network for pages first), but the
 * app opened from the home screen can stay in memory for days, moving between
 * pages without loading a new document, so it would keep running the build it
 * started with.
 *
 * When the app comes back to the front, or moves to another page, it asks
 * the server which build is live (`/build.txt`, written by `vite.config.ts`).
 * If it is not this one, the next move to another page is a full load
 * instead, so the learner lands on the new build without a notice and never
 * mid-drive: nothing in a drive changes the address.
 */
import * as React from "react";
import { useLocation } from "react-router";

/** The commit this code was built from (`vite.config.ts`), or `dev`. */
const THIS_BUILD = import.meta.env.VITE_APP_VERSION as string | undefined;
/** Not `.json`: the service worker serves those from its cache first. */
export const BUILD_FILE = "/build.txt";
/**
 * At most this often per open page, so a learner flicking between apps or
 * pages costs nothing (owner, 2026-12-10: every check is a request to the host).
 */
const EVERY_MS = 30 * 60 * 1000;
/**
 * The live build a reload was last made for. If the page still runs older
 * code after it (a deploy gone wrong), it is not reloaded again on every move.
 */
const RELOADED_FOR = "driverush:reloaded-for";

function reloadedFor(): string | null {
  try {
    return window.sessionStorage.getItem(RELOADED_FOR);
  } catch {
    return null;
  }
}

export function useFreshBuild(): void {
  const location = useLocation();
  /** The newer build that is live, once seen. */
  const stale = React.useRef<string | null>(null);
  const checked = React.useRef(0);

  const check = React.useCallback(async () => {
    if (!import.meta.env.PROD || !THIS_BUILD || THIS_BUILD === "dev") return;
    if (stale.current || Date.now() - checked.current < EVERY_MS) return;
    checked.current = Date.now();
    try {
      const response = await fetch(BUILD_FILE, { cache: "no-store" });
      if (!response.ok) return;
      const live = (await response.text()).trim();
      if (live && live !== THIS_BUILD && live !== reloadedFor()) {
        stale.current = live;
      }
    } catch {
      // Offline: carry on with the build already running.
    }
  }, []);

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [check]);

  // A move to another page or level (not a #jump on the same page).
  const page = location.pathname + location.search;
  const was = React.useRef(page);
  React.useEffect(() => {
    if (was.current === page) return;
    was.current = page;
    if (stale.current) {
      // The address is already the new page: load it whole, on the new build.
      try {
        window.sessionStorage.setItem(RELOADED_FOR, stale.current);
      } catch {
        // Without storage it may reload once more on a later move. Fine.
      }
      leave();
      return;
    }
    void check();
  }, [page, check]);
}

/** The address a whole load was last made for (see `shouldLoadWhole`). */
const RELOADED_PATH = "driverush:reloaded-404";

/** Set once a reload has begun: the page is going, its errors are not news. */
let leaving = false;

/**
 * True once this page has started reloading itself. Errors raised while it
 * goes (a lazy part that can't load, a move cut short) are dropped before
 * they reach PostHog (`before_send`, `lib/posthog.ts`).
 */
export function isLeaving(): boolean {
  return leaving;
}

function leave(): void {
  leaving = true;
  window.location.reload();
}

/** React Router's words when the back cache brings back a page from an older build. */
const MANIFEST_MISMATCH =
  "Unable to discover routes due to manifest version mismatch.";
/** How each browser says a script file this build asked for is gone. */
const MISSING_CODE_RE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

/**
 * Why an error means this page runs code older than the server's, so a whole
 * load fixes it, or `null` when it does not:
 * - `missing-page`: a move inside the app ended on "No route matches". React
 *   Router finds pages it has not loaded yet by asking the server
 *   (`/__manifest`); after a deploy, or when an old page comes back from the
 *   browser's back cache, it can give up and call a real page missing.
 * - `old-manifest`: the back button brought a page back from the browser's
 *   cache after a deploy, and React Router could not find its routes.
 * - `missing-code`: a part of the page this build split off is gone from the
 *   server, replaced by the new build's.
 */
export function staleBuildReason(
  error: unknown,
): "missing-page" | "old-manifest" | "missing-code" | null {
  const response = error as { status?: unknown; internal?: unknown } | null;
  if (response?.status === 404 && response.internal === true) {
    return "missing-page";
  }
  if (!(error instanceof Error)) return null;
  if (error.message === MANIFEST_MISMATCH) return "old-manifest";
  if (MISSING_CODE_RE.test(error.message)) return "missing-code";
  return null;
}

/**
 * A move that failed because the phone lost its connection on the way
 * ("Failed to fetch" in Chrome, "Load failed" in Safari, "NetworkError" in
 * Firefox), not because anything is broken. A missing script file says
 * "Failed to fetch" too, but that is {@link staleBuildReason}'s.
 */
export function isConnectionError(error: unknown): boolean {
  if (!(error instanceof TypeError)) return false;
  if (MISSING_CODE_RE.test(error.message)) return false;
  return /^(Failed to fetch|Load failed|NetworkError|Network request failed)/i.test(
    error.message,
  );
}

/** Not already reloaded for this address (a broken deploy must not loop). */
function notReloadedHere(): boolean {
  try {
    return (
      window.sessionStorage.getItem(RELOADED_PATH) !== window.location.pathname
    );
  } catch {
    return true;
  }
}

/**
 * True when the error page should not show but load the address whole
 * instead, on the server's newest build (see {@link staleBuildReason}). Once
 * per address, never offline, never while rendering on the server. A missing
 * page is reloaded only when the move happened inside the app: the
 * document's own address that is missing is the server's own "Road closed".
 */
export function shouldLoadWhole(error: unknown): boolean {
  if (typeof window === "undefined") return false;
  const reason = staleBuildReason(error);
  if (!reason) return false;
  if (navigator.onLine === false) return false;
  if (reason === "missing-page") {
    const entry = performance.getEntriesByType?.("navigation")[0];
    if (!entry) return false;
    try {
      if (new URL(entry.name).pathname === window.location.pathname) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return notReloadedHere();
}

/** Loads the address whole, once (see `shouldLoadWhole`). */
export function loadWhole(): void {
  try {
    window.sessionStorage.setItem(RELOADED_PATH, window.location.pathname);
  } catch {
    // Without storage a second failure here may reload once more. Fine.
  }
  leave();
}

/**
 * Vite's `vite:preloadError`: a part of the page split into its own file
 * (the 3D sign trainer, a lesson's scene) is gone after a deploy. Loads the
 * address whole on the new build, once per address, instead of letting the
 * part fail. Started from `entry.client.tsx`.
 */
export function reloadOnMissingCode(): void {
  window.addEventListener("vite:preloadError", () => {
    if (navigator.onLine === false || !notReloadedHere()) return;
    loadWhole();
  });
}
