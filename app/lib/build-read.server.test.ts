import { afterEach, describe, expect, it, vi } from "vitest";

import {
  forgetBoardSchools,
  readBoardSchools,
} from "~/lib/board/school-catalog.server";
import { freshness } from "~/lib/fresh-list";

import {
  BUILD_READ_TIMEOUT_MS,
  listsReadAt,
  prerendering,
  readTimeoutMs,
} from "./build-read.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  forgetBoardSchools();
});

describe("database reads while the build prerenders", () => {
  it("keep their own time limit outside the build", () => {
    vi.stubEnv("IS_RR_BUILD_REQUEST", "");
    expect(prerendering()).toBe(false);
    expect(readTimeoutMs(8_000)).toBe(8_000);
  });

  it("get the build's shorter limit inside it, well under the prerender's 10 seconds", () => {
    vi.stubEnv("IS_RR_BUILD_REQUEST", "yes");
    expect(prerendering()).toBe(true);
    expect(readTimeoutMs(8_000)).toBe(BUILD_READ_TIMEOUT_MS);
    expect(readTimeoutMs(1_000)).toBe(1_000);
    expect(BUILD_READ_TIMEOUT_MS).toBeLessThanOrEqual(5_000);
  });

  it("fall back once at build and let the rest of the pages go on without waiting", async () => {
    vi.stubEnv("IS_RR_BUILD_REQUEST", "yes");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn(() =>
      Promise.reject(new DOMException("timed out", "TimeoutError")),
    );
    vi.stubGlobal("fetch", fetch);

    expect(await readBoardSchools()).toEqual({ list: [], ok: false });
    const asked = fetch.mock.calls.length;
    expect(asked).toBeGreaterThan(0);
    expect(await readBoardSchools()).toEqual({ list: [], ok: false });
    expect(fetch.mock.calls.length).toBe(asked);
  });

  it("mark a fallback list old, so the browser asks for it at once", () => {
    const now = 1_765_000_000_000;
    expect(listsReadAt(true, now)).toBe(now);
    expect(freshness(listsReadAt(true, now), null, now + 1_000)).toBe("fresh");
    expect(freshness(listsReadAt(false, now), null, now + 1_000)).toBe("ask");
  });
});
