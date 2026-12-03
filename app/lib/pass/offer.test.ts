import { describe, expect, it } from "vitest";

import { COURSE_LEVELS, learnedKey } from "~/lib/board/curriculum";

import {
  boardMoment,
  claimOffer,
  offerShown,
  pickMoment,
  sayList,
  streakMoment,
} from "./offer";

/** A tab's sessionStorage, in memory. */
function session(): Pick<Storage, "getItem" | "setItem"> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

/** Saved board progress with levels 1 to `n` done (read or learned). */
/** Every level up to `n` done: learned, and its drives passed (a star). */
function doneTo(n: number) {
  const upTo = COURSE_LEVELS.filter((l) => l.n <= n);
  return {
    learned: upTo.flatMap((l) =>
      l.kind === "watch" ? [l.demo] : [learnedKey(l)],
    ),
    bestStars: Object.fromEntries(
      upTo.flatMap((l) => ("challenge" in l ? [[l.challenge, 1]] : [])),
    ),
  };
}

describe("an offer once a session", () => {
  it("shows the first offer and no other in the same session", () => {
    const tab = session();
    expect(claimOffer(tab, "level_done")).toBe(true);
    expect(offerShown(tab)).toBe("level_done");
    expect(claimOffer(tab, "streak")).toBe(false);
    expect(claimOffer(tab, "level_done")).toBe(false);
  });

  it("starts again in a new session", () => {
    expect(claimOffer(session(), "streak")).toBe(true);
  });

  it("shows none where storage is blocked", () => {
    expect(claimOffer(null, "streak")).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
    };
    expect(claimOffer(broken, "streak")).toBe(false);
  });
});

describe("the board's moment", () => {
  it("waits until the next level is the first a pass opens", () => {
    expect(boardMoment(doneTo(0))).toBeNull();
    expect(boardMoment(doneTo(13))).toBeNull();
  });

  it("leads with what they did, then what is next", () => {
    expect(boardMoment(doneTo(16))).toEqual({
      surface: "level_done",
      title: "You've passed 16 levels.",
      next: "The roundabout, routes and parking are next",
    });
  });
});

describe("the streak's moment", () => {
  it("comes on day 3", () => {
    expect(streakMoment(2)).toBeNull();
    expect(streakMoment(3)?.title).toBe("3 days in a row.");
  });
});

describe("pickMoment", () => {
  it("offers nothing to a learner with a pass", () => {
    expect(
      pickMoment({
        full: true,
        board: doneTo(14),
        theory: null,
        streakDays: 9,
      }),
    ).toBeNull();
  });

  it("puts the board first, then the streak", () => {
    expect(
      pickMoment({
        full: false,
        board: doneTo(16),
        theory: null,
        streakDays: 5,
      })?.surface,
    ).toBe("level_done");
    expect(
      pickMoment({ full: false, board: doneTo(3), theory: null, streakDays: 5 })
        ?.surface,
    ).toBe("streak");
  });

  it("says lists the way a person would", () => {
    expect(sayList(["Routes", "Parking"])).toBe("Routes and parking");
    expect(sayList(["Parking"])).toBe("Parking");
  });
});
