import { afterEach, describe, expect, it, vi } from "vitest";

import { forgetOpeningTurn, takeOpeningTurn } from "./opening-turn";

/** A tab whose session keeps `kept`, or one whose storage throws. */
function tab(kept = new Map<string, string>(), refuses = false) {
  const no = () => {
    throw new Error("storage refused");
  };
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: refuses ? no : (key: string) => kept.get(key) ?? null,
      setItem: refuses
        ? no
        : (key: string, value: string) => void kept.set(key, value),
      removeItem: refuses ? no : (key: string) => void kept.delete(key),
    },
  });
  return kept;
}

afterEach(() => {
  forgetOpeningTurn();
  vi.unstubAllGlobals();
});

describe("the opening turn round the car", () => {
  it("plays on a visit's first drive only, retries included", () => {
    tab();
    expect(takeOpeningTurn()).toBe(true);
    expect(takeOpeningTurn()).toBe(false);
    expect(takeOpeningTurn()).toBe(false);
  });

  it("does not play again after a reload in the same tab", () => {
    const kept = tab();
    expect(takeOpeningTurn()).toBe(true);
    // A reload: the page's memory is gone, the tab's session is not.
    forgetOpeningTurn();
    kept.set("driverush:opening-turn", "1");
    tab(kept);
    expect(takeOpeningTurn()).toBe(false);
  });

  it("plays once per page when the browser keeps nothing", () => {
    tab(new Map(), true);
    expect(takeOpeningTurn()).toBe(true);
    expect(takeOpeningTurn()).toBe(false);
  });
});
