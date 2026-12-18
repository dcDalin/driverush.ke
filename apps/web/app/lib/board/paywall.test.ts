import { describe, expect, it } from "vitest";

import type { Entitlement } from "~/database/types";

import { ALL_LEVELS, COURSE_LEVELS, MOCK_LEVEL_ID } from "./curriculum";
import {
  FREE_COURSE_LEVELS,
  FREE_RUN_END,
  freeInUnit,
  levelFree,
  levelOfTask,
  levelPaywalled,
  playTarget,
  trackEnded,
} from "./paywall";

const free = { tier: "free", full_access: false } as Entitlement;
const paid = { tier: "paid", full_access: true } as Entitlement;
const school = { tier: "school", full_access: true } as Entitlement;
const linkedOnly = { tier: "school", full_access: false } as Entitlement;
/** Playing on a school pass that has ended: its progress is view only. */
const ended = {
  tier: "free",
  full_access: false,
  writable: false,
} as Entitlement;

const level = (n: number) => COURSE_LEVELS.find((l) => l.n === n)!;
const mock = ALL_LEVELS.find((l) => l.id === MOCK_LEVEL_ID)!;

/**
 * The free part, written out by hand (owner, 2026-12-03): units 1 and 2
 * (levels 1 to 11), and a taste of each later unit up to and including its
 * first drive: the roundabout (12 to 14), routes (23 to 25) and parking
 * (44 to 46). Lessons took the place of decks and watch levels (owner,
 * 2026-12-04). A change to the course that moves these fails here, so the
 * copy that names them is looked at again.
 */
const FREE_BY_HAND = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 23, 24, 25, 44, 45, 46,
]);

describe("levelFree", () => {
  it.each(COURSE_LEVELS.map((l) => [l.n, l.id, l.unit] as const))(
    "level %i (%s, %s) is free only where the rules say",
    (n) => {
      expect(levelFree(level(n))).toBe(FREE_BY_HAND.has(n));
    },
  );

  it("frees units 1 and 2 in full", () => {
    expect(FREE_RUN_END).toBe(11);
    expect(freeInUnit("board")).toBe(5);
    expect(freeInUnit("lanes")).toBe(6);
  });

  it("frees every later unit up to and including its first drive", () => {
    for (const unit of ["roundabout", "routes", "parking"])
      expect(freeInUnit(unit)).toBe(3);
  });

  it("leaves the mock test to its free try", () => {
    expect(levelFree(mock)).toBe(false);
    expect(FREE_COURSE_LEVELS).toHaveLength(FREE_BY_HAND.size);
  });
});

describe("levelOfTask", () => {
  it("finds the drive level a `?task=` belongs to", () => {
    const free = levelOfTask("straight");
    expect(free?.kind).toBe("drive");
    expect(free && levelFree(free)).toBe(true);
    const walled = levelOfTask("left");
    expect(walled && levelFree(walled)).toBe(false);
    expect(levelOfTask("no-such-task")).toBeUndefined();
    expect(levelOfTask(null)).toBeUndefined();
  });

  it("walls a task of a walled level for a guest and a free learner", () => {
    const task = levelOfTask("park-flush")!;
    expect(levelPaywalled(task, null)).toBe(true);
    expect(levelPaywalled(task, free)).toBe(true);
    expect(levelPaywalled(task, paid)).toBe(false);
  });
});

describe("the play page's gate (`playTarget`)", () => {
  const address = {
    level: null,
    task: null,
    learn: false,
    free: false,
    daily: false,
  };

  it("asks about a `?task=`'s level, so a walled task shows the wall", () => {
    const target = playTarget({ ...address, task: "park-flush" });
    expect(target?.unit).toBe("parking");
    expect(target && levelPaywalled(target, null)).toBe(true);
    expect(target && levelPaywalled(target, paid)).toBe(false);
  });

  it("leaves today's drive, free drive and exploring open", () => {
    expect(playTarget({ ...address, task: "park-angle", daily: true })).toBe(
      undefined,
    );
    expect(playTarget({ ...address, free: true })).toBeUndefined();
    expect(playTarget({ ...address, learn: true })).toBeUndefined();
  });

  it("is the level asked for, or the mock test for a plain round", () => {
    expect(playTarget({ ...address, level: level(17).id })?.n).toBe(17);
    expect(playTarget(address)?.kind).toBe("mock");
  });
});

describe("levelPaywalled", () => {
  it("keeps every free level open to guests and free learners", () => {
    for (const n of FREE_BY_HAND) {
      expect(levelPaywalled(level(n), null)).toBe(false);
      expect(levelPaywalled(level(n), free)).toBe(false);
    }
  });

  it("asks for a pass on the rest", () => {
    expect(levelPaywalled(level(17), null)).toBe(true);
    expect(levelPaywalled(level(COURSE_LEVELS.length), free)).toBe(true);
  });

  it("opens everything with a pass of their own or their school's", () => {
    for (const e of [paid, school]) {
      expect(levelPaywalled(level(COURSE_LEVELS.length), e)).toBe(false);
      expect(levelPaywalled(mock, e, { mockTriesUsed: 9 })).toBe(false);
    }
  });

  it("keeps a learner linked to a school but without a pass on the free levels", () => {
    expect(levelPaywalled(level(14), linkedOnly)).toBe(false);
    expect(levelPaywalled(level(17), linkedOnly)).toBe(true);
  });

  it("gives one free try at the mock test", () => {
    expect(levelPaywalled(mock, free, { mockTriesUsed: 0 })).toBe(false);
    expect(levelPaywalled(mock, free, { mockTriesUsed: 1 })).toBe(true);
  });
});

describe("trackEnded", () => {
  it("is true only when the chosen track may not be saved", () => {
    expect(trackEnded(ended)).toBe(true);
    expect(trackEnded({ ...free, writable: true })).toBe(false);
    expect(trackEnded({ ...paid, writable: true })).toBe(false);
  });
  it("is false for guests", () => {
    expect(trackEnded(null)).toBe(false);
  });
  it("is false when the answer does not say (an older entitlement)", () => {
    expect(trackEnded(free)).toBe(false);
  });
});

describe("levelPaywalled on an ended pass", () => {
  it("walls even level 1 and the first mock test", () => {
    expect(levelPaywalled(level(1), ended)).toBe(true);
    expect(levelPaywalled(mock, ended, { mockTriesUsed: 0 })).toBe(true);
  });
  it("walls it even if full access were somehow set", () => {
    expect(
      levelPaywalled(level(1), { ...ended, full_access: true } as Entitlement),
    ).toBe(true);
  });
});

describe("levelPaywalled on a running pass", () => {
  it("opens level 40", () => {
    expect(levelPaywalled(level(40), { ...paid, writable: true })).toBe(false);
    expect(levelPaywalled(level(40), { ...school, writable: true })).toBe(
      false,
    );
  });
  it("keeps level 40 shut for a guest", () => {
    expect(levelPaywalled(level(40), null)).toBe(true);
  });
});
