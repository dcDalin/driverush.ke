import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ALL_LEVELS, COURSE_LEVELS, MOCK_LEVEL_ID } from "./curriculum";
import {
  countMockTry,
  mightBeLocked,
  mockTriesUsed,
  passHref,
  paywallOn,
} from "./use-paywall";

const level = (n: number) => COURSE_LEVELS.find((l) => l.n === n)!;
const mock = ALL_LEVELS.find((l) => l.id === MOCK_LEVEL_ID)!;

/** A phone's storage, in memory. */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

beforeEach(() => {
  vi.stubGlobal("window", { localStorage: memoryStorage() });
});
afterEach(() => vi.unstubAllGlobals());

describe("the paywall", () => {
  it("is on wherever accounts are, with no switch of its own", () => {
    expect(paywallOn({})).toBe(false);
    expect(
      paywallOn({
        VITE_SUPABASE_URL: "http://127.0.0.1:54721",
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      }),
    ).toBe(true);
  });
});

describe("passHref", () => {
  it("comes back to the level, or to the board for the mock test", () => {
    expect(passHref(level(15))).toBe(`/pass?level=${level(15).id}`);
    expect(passHref(mock)).toBe("/pass");
  });
});

describe("mightBeLocked", () => {
  it("waits for the answer only where a pass could matter", () => {
    expect(mightBeLocked(level(13))).toBe(false);
    expect(mightBeLocked(level(14))).toBe(false);
    expect(mightBeLocked(level(16))).toBe(false);
    expect(mightBeLocked(level(17))).toBe(true);
    expect(mightBeLocked(mock)).toBe(true);
  });
});

describe("mock tries", () => {
  it("count the ones started on this phone", () => {
    expect(mockTriesUsed()).toBe(0);
    countMockTry();
    expect(mockTriesUsed()).toBe(1);
  });

  it("count a mock test finished on another phone (the synced board)", () => {
    window.localStorage.setItem(
      "driverush:board",
      JSON.stringify({
        state: { mockBest: { clean: 3, total: 5, day: "2026-12-01" } },
      }),
    );
    expect(mockTriesUsed()).toBe(1);
  });
});
