import { afterEach, describe, expect, it, vi } from "vitest";

import {
  isConnectionError,
  isLeaving,
  reloadOnMissingCode,
  shouldLoadWhole,
  staleBuildReason,
} from "./fresh-build";

/** React Router's 404 for an address it could not match in the browser. */
const noRouteMatches = {
  status: 404,
  statusText: "Not Found",
  internal: true,
  data: 'Error: No route matches URL "/model-town-board"',
};
const manifestMismatch = new Error(
  "Unable to discover routes due to manifest version mismatch.",
);
const missingChunk = new TypeError(
  "Failed to fetch dynamically imported module: https://driverush.ke/assets/sign-3d-canvas-BZFg-1QC.js",
);

/** A browser with a page at `here`, first loaded at `loaded`. */
function browser({
  here = "/road-signs",
  loaded = "/",
  online = true,
}: { here?: string; loaded?: string; online?: boolean } = {}) {
  const store = new Map<string, string>();
  const listeners = new Map<string, () => void>();
  const reload = vi.fn();
  vi.stubGlobal("window", {
    location: { pathname: here, reload },
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
    addEventListener: (name: string, run: () => void) =>
      listeners.set(name, run),
  });
  vi.stubGlobal("navigator", { onLine: online });
  vi.stubGlobal("performance", {
    getEntriesByType: () => [{ name: `https://driverush.ke${loaded}` }],
  });
  return {
    reload,
    fire: (name: string) => listeners.get(name)?.(),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("staleBuildReason", () => {
  it("names each way an older build shows itself", () => {
    expect(staleBuildReason(noRouteMatches)).toBe("missing-page");
    expect(staleBuildReason(manifestMismatch)).toBe("old-manifest");
    expect(staleBuildReason(missingChunk)).toBe("missing-code");
    expect(
      staleBuildReason(new TypeError("Importing a module script failed.")),
    ).toBe("missing-code");
  });

  it("leaves real errors and real 404s alone", () => {
    expect(staleBuildReason(new Error("blocks is not defined"))).toBeNull();
    expect(staleBuildReason(new TypeError("Failed to fetch"))).toBeNull();
    expect(
      staleBuildReason({
        status: 404,
        statusText: "Not Found",
        internal: false,
      }),
    ).toBeNull();
    expect(staleBuildReason(null)).toBeNull();
  });
});

describe("isConnectionError", () => {
  it("is a lost connection in every browser's words", () => {
    expect(isConnectionError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isConnectionError(new TypeError("Load failed"))).toBe(true);
    expect(
      isConnectionError(
        new TypeError("NetworkError when attempting to fetch resource."),
      ),
    ).toBe(true);
  });

  it("is not a missing script file or another error", () => {
    expect(isConnectionError(missingChunk)).toBe(false);
    expect(isConnectionError(new Error("Failed to fetch"))).toBe(false);
    expect(isConnectionError(new TypeError("x is undefined"))).toBe(false);
  });
});

describe("shouldLoadWhole", () => {
  it("reloads a page from an older build once per address", () => {
    browser({ here: "/road-signs/stop" });
    expect(shouldLoadWhole(manifestMismatch)).toBe(true);
    window.sessionStorage.setItem("driverush:reloaded-404", "/road-signs/stop");
    expect(shouldLoadWhole(manifestMismatch)).toBe(false);
  });

  it("never reloads offline", () => {
    browser({ online: false });
    expect(shouldLoadWhole(manifestMismatch)).toBe(false);
    expect(shouldLoadWhole(missingChunk)).toBe(false);
  });

  it("reloads a missing page only after a move inside the app", () => {
    browser({ here: "/road-signs", loaded: "/" });
    expect(shouldLoadWhole(noRouteMatches)).toBe(true);
    browser({ here: "/road-signs", loaded: "/road-signs" });
    expect(shouldLoadWhole(noRouteMatches)).toBe(false);
  });

  it("shows the error page for a real break", () => {
    browser();
    expect(shouldLoadWhole(new Error("blocks is not defined"))).toBe(false);
  });
});

describe("reloadOnMissingCode", () => {
  it("reloads once for a missing part, then lets it fail", () => {
    const page = browser({ here: "/road-signs/3d" });
    reloadOnMissingCode();
    page.fire("vite:preloadError");
    expect(page.reload).toHaveBeenCalledTimes(1);
    expect(isLeaving()).toBe(true);
    page.fire("vite:preloadError");
    expect(page.reload).toHaveBeenCalledTimes(1);
  });
});
