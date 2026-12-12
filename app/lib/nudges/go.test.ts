import { describe, expect, it } from "vitest";

import type { Entitlement } from "~/database/types";
import { COURSE_LEVELS, type CourseProgress } from "~/lib/board/curriculum";
import { levelFree } from "~/lib/board/paywall";
import { levelHref } from "~/lib/board-guides";

import {
  goDriveHref,
  goRedoHref,
  redoLevel,
  todaysDriveHref,
  withNudgeParams,
} from "./go";
import { nudgeOf, withoutNudge } from "./use-nudge-opened";

const NOW = new Date("2026-12-12T16:00:00Z").getTime();

/** The first `n` levels of the course done, each drive at `score`. */
type Progress = CourseProgress & {
  bestScores: Record<string, { score: number }>;
};

function doneUpTo(n: number, score = 1000): Progress {
  const progress = {
    learned: [] as string[],
    bestStars: {} as Record<string, number>,
    bestScores: {} as Record<string, { score: number }>,
  };
  for (const level of COURSE_LEVELS.slice(0, n)) {
    if (level.kind === "drive") {
      progress.bestStars[level.challenge] = 3;
      progress.bestScores[level.challenge] = { score };
    } else if (level.kind === "watch") progress.learned.push(level.demo);
    else progress.learned.push(`lv:${level.id}`);
  }
  return progress;
}

const PASS = { full_access: true, writable: true } as Entitlement;
const FIRST_LOCKED = COURSE_LEVELS.findIndex((l) => !levelFree(l));
const DRIVES = COURSE_LEVELS.filter((l) => l.kind === "drive" && levelFree(l));

describe("/go/drive", () => {
  it("opens the next level of the course, level 1 for a new learner", () => {
    expect(goDriveHref({ board: null, entitlement: null }, NOW)).toBe(
      levelHref(COURSE_LEVELS[0]!.id),
    );
    expect(goDriveHref({ board: doneUpTo(3), entitlement: null }, NOW)).toBe(
      levelHref(COURSE_LEVELS[3]!.id),
    );
  });

  it("opens today's drive, never a paywall, when the next level needs a pass", () => {
    const board = doneUpTo(FIRST_LOCKED);
    expect(goDriveHref({ board, entitlement: null }, NOW)).toBe(
      todaysDriveHref(NOW),
    );
    expect(todaysDriveHref(NOW)).toMatch(/daily=1/);
    // With a pass running, the level itself.
    expect(goDriveHref({ board, entitlement: PASS }, NOW)).toBe(
      levelHref(COURSE_LEVELS[FIRST_LOCKED]!.id),
    );
  });

  it("opens today's drive on an ended pass (read only)", () => {
    const ended = { full_access: false, writable: false } as Entitlement;
    expect(goDriveHref({ board: doneUpTo(1), entitlement: ended }, NOW)).toBe(
      todaysDriveHref(NOW),
    );
  });

  it("opens the game for the mock once every level is done, with a pass", () => {
    const board = doneUpTo(COURSE_LEVELS.length);
    expect(goDriveHref({ board, entitlement: PASS }, NOW)).toBe(
      "/model-town-board/play",
    );
    expect(goDriveHref({ board, entitlement: null }, NOW)).toBe(
      todaysDriveHref(NOW),
    );
  });
});

describe("/go/redo", () => {
  it("picks the driven level with the most points still to win", () => {
    const board = doneUpTo(FIRST_LOCKED + 3, 900);
    const weak = COURSE_LEVELS[FIRST_LOCKED + 1]!;
    if (weak.kind !== "drive") throw new Error("not a drive");
    board.bestScores[weak.challenge] = { score: 400 };
    expect(redoLevel({ board, entitlement: PASS })?.id).toBe(weak.id);
    expect(goRedoHref({ board, entitlement: PASS }, null, NOW)).toBe(
      levelHref(weak.id),
    );
    // Without a pass, only the free drives: the first one.
    expect(redoLevel({ board, entitlement: null })?.id).toBe(DRIVES[0]!.id);
  });

  it("takes the level an email named, when it is open", () => {
    const board = doneUpTo(FIRST_LOCKED, 900);
    const named = DRIVES[0]!;
    expect(goRedoHref({ board, entitlement: null }, named.id, NOW)).toBe(
      levelHref(named.id),
    );
    // A locked one falls back to the pick.
    const locked = COURSE_LEVELS[FIRST_LOCKED]!;
    expect(goRedoHref({ board, entitlement: null }, locked.id, NOW)).not.toBe(
      levelHref(locked.id),
    );
  });

  it("goes on to the next drive when every drive is already perfect", () => {
    const board = doneUpTo(3, 1000);
    expect(goRedoHref({ board, entitlement: null }, null, NOW)).toBe(
      goDriveHref({ board, entitlement: null }, NOW),
    );
  });
});

describe("the nudge's own parameters", () => {
  it("ride through to where the learner lands", () => {
    const from = new URLSearchParams("nudge=streak_at_risk&ch=email&id=x");
    expect(withNudgeParams("/model-town-board/play?level=a", from)).toBe(
      "/model-town-board/play?level=a&nudge=streak_at_risk&ch=email",
    );
    expect(withNudgeParams("/home", new URLSearchParams(""))).toBe("/home");
  });

  it("are read once on landing and taken off the address", () => {
    expect(nudgeOf("?level=a&nudge=overtaken&ch=email")).toEqual({
      kind: "overtaken",
      channel: "email",
    });
    expect(nudgeOf("?nudge=x%3Cscript")).toBeNull();
    expect(nudgeOf("?nudge=week_recap")).toEqual({
      kind: "week_recap",
      channel: "unknown",
    });
    expect(withoutNudge("?level=a&nudge=overtaken&ch=email")).toBe("?level=a");
    expect(withoutNudge("?nudge=overtaken&ch=email")).toBe("");
  });
});
