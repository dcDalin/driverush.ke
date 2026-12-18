import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  BOARD_CHALLENGES,
  challengeById,
  isRouteTask,
} from "@workspace/board-core/challenges";
import { BOARD_FEATURES } from "@workspace/board-core/features";
import { ROUTE_DEMOS } from "@workspace/board-core/route-demos";
import { describe, expect, it } from "vitest";

import { BOARD_LESSON_FILES } from "~/content/board/lessons";
import { levelHref } from "~/lib/board-guides";

import {
  ALL_LEVELS,
  COURSE_LEVELS,
  doneCount,
  learnedKey,
  levelAfter,
  levelBefore,
  levelById,
  levelDone,
  levelState,
  nextLevel,
  readiness,
  replacedIds,
  UNITS,
  unitState,
  weakestDrive,
} from "./curriculum";
import { levelSlides } from "./curriculum-content";
import { drivePoint } from "./drive-point";

const EMPTY = { learned: [], bestStars: {} };

describe("the course", () => {
  it("numbers the levels straight through, with ids that are all different", () => {
    expect(ALL_LEVELS.map((l) => l.n)).toEqual(ALL_LEVELS.map((_, i) => i + 1));
    expect(new Set(ALL_LEVELS.map((l) => l.id)).size).toBe(ALL_LEVELS.length);
  });

  it("drives every task exactly once, under the task's own title", () => {
    const driven = ALL_LEVELS.flatMap((l) =>
      l.kind === "drive" ? [l.challenge] : [],
    );
    expect([...driven].sort()).toEqual(
      BOARD_CHALLENGES.map((c) => c.id).sort(),
    );
    for (const level of ALL_LEVELS) {
      if (level.kind !== "drive") continue;
      expect(challengeById(level.challenge)?.title).toBe(level.title);
    }
  });

  it("plays every lesson exactly once, under the lesson's own title and level", () => {
    // A route demo is watched in a watch level, or in the lesson that took
    // its watch level over (owner, 2026-12-04).
    const watched = ALL_LEVELS.flatMap((l) =>
      l.kind === "watch"
        ? [l.demo]
        : l.kind === "lesson"
          ? replacedIds(l)
              .filter((id) => id.startsWith("watch-"))
              .map((id) => id.slice("watch-".length))
          : [],
    );
    expect([...watched].sort()).toEqual(ROUTE_DEMOS.map((l) => l.id).sort());
    for (const level of ALL_LEVELS) {
      if (level.kind !== "watch") continue;
      const lesson = ROUTE_DEMOS.find((l) => l.id === level.demo);
      expect(lesson?.title).toBe(level.title);
      expect(lesson?.level).toBe(level.difficulty);
    }
  });

  it("shows every painted thing on the board, each deck's once", () => {
    const decks = ALL_LEVELS.flatMap((l) =>
      l.kind === "slides"
        ? l.slides.flatMap((s) => ("feature" in s ? [s.feature] : []))
        : [],
    );
    expect(new Set(decks).size).toBe(decks.length);
    // A lesson shows them as pictures (`<BoardLook at>`) and asks after them
    // (`<BoardFind feature>`): never again on a deck.
    const lessons = Object.values(BOARD_LESSON_FILES).flatMap((file) => {
      const source = readFileSync(
        join(import.meta.dirname, "../../content/board", file),
        "utf8",
      );
      return [
        ...source.matchAll(/<BoardLook at="([^"]+)"/g),
        ...source.matchAll(/<BoardFind[^>]* feature="([^"]+)"/g),
      ].flatMap((m) => m[1]!.split(/\s+/));
    });
    for (const id of lessons) {
      expect(BOARD_FEATURES.some((f) => f.id === id)).toBe(true);
      expect(decks).not.toContain(id);
    }
    expect([...new Set([...decks, ...lessons])].sort()).toEqual(
      BOARD_FEATURES.map((f) => f.id).sort(),
    );
  });

  it("has words and a place to look for every card", () => {
    for (const level of ALL_LEVELS) {
      if (level.kind !== "slides") continue;
      const cards = levelSlides(level);
      expect(cards.length).toBe(level.slides.length);
      for (const card of cards) {
        expect(card.title.length).toBeGreaterThan(0);
        expect(card.note.length).toBeGreaterThan(0);
        expect(card.box).not.toBeNull();
        // House rule: no em dashes in anything a learner reads.
        expect(card.title + card.note).not.toContain("—");
      }
    }
  });

  it("teaches before it asks: no unit drives before it has taught", () => {
    for (const unit of UNITS) {
      if (unit.id === "mock") continue;
      expect(unit.levels[0]!.kind).not.toBe("drive");
    }
    // The board and the lanes come before any driving at all.
    const firstDrive = ALL_LEVELS.findIndex((l) => l.kind === "drive");
    const before = ALL_LEVELS.slice(0, firstDrive).map((l) => l.unit);
    expect(before).toContain("board");
    expect(before).toContain("lanes");
  });

  it("shows a route driven before the learner drives it", () => {
    for (const level of ALL_LEVELS) {
      if (level.kind !== "drive") continue;
      const task = challengeById(level.challenge);
      if (!task || !isRouteTask(task)) continue;
      if (task.block) {
        // A blocked road is worked out, not watched: the rule comes first.
        const rule = ALL_LEVELS.find((l) => l.id === "blocked-roads");
        expect(rule, level.id).toBeDefined();
        expect(rule!.n).toBeLessThan(level.n);
        continue;
      }
      const shown = ALL_LEVELS.find(
        (l) => l.kind === "watch" && l.demo === task.demo,
      );
      expect(shown, level.id).toBeDefined();
      expect(shown!.n).toBeLessThan(level.n);
    }
  });
});

describe("progress through the course", () => {
  it("starts at level 1 and ends at the mock test", () => {
    expect(nextLevel(EMPTY).n).toBe(1);
    const all = {
      learned: [
        ...ROUTE_DEMOS.map((l) => l.id),
        ...COURSE_LEVELS.map((l) => learnedKey(l)),
      ],
      bestStars: Object.fromEntries(BOARD_CHALLENGES.map((c) => [c.id, 1])),
    };
    expect(doneCount(all)).toBe(COURSE_LEVELS.length);
    expect(nextLevel(all).kind).toBe("mock");
  });

  it("counts lessons watched and tasks passed before there were levels", () => {
    const saved = {
      learned: ["straight-over", "first-exit"],
      bestStars: { straight: 2 },
    };
    expect(levelDone(levelById("drive-straight")!, saved)).toBe(true);
    // An old link to a watch level a lesson took over opens the lesson.
    expect(levelById("watch-straight-over")!.id).toBe("roundabout-ways");
    // Having passed a task, the first drive counts as had. Continue goes to
    // the first thing not done, which is the first lesson.
    expect(nextLevel(saved).id).toBe("board-roads");
  });

  it("counts a lesson done only once the lesson itself is finished", () => {
    // The levels it took the place of are retired: the database counts
    // only the lesson, so the phone does too (a school's view agrees).
    const lesson = levelById("board-roads")!;
    const before = {
      learned: ["lv:roads", "lv:roundabout-parts", "lv:lines"],
      bestStars: {},
    };
    expect(levelDone(lesson, before)).toBe(false);
    expect(
      levelDone(lesson, { learned: ["lv:board-roads"], bestStars: {} }),
    ).toBe(true);
    expect(
      levelDone(levelById("roundabout-ways")!, {
        learned: ["straight-over", "first-exit"],
        bestStars: {},
      }),
    ).toBe(false);
  });

  it("gives every lesson level its lesson file, and opens it in the player", () => {
    const lessons = ALL_LEVELS.filter((l) => l.kind === "lesson");
    expect(lessons.map((l) => l.id).sort()).toEqual(
      Object.keys(BOARD_LESSON_FILES).sort(),
    );
    for (const level of lessons) {
      expect(levelHref(level.id)).toBe(`/model-town-board/learn/${level.id}`);
      // An old link to a level it took over opens the lesson.
      for (const id of replacedIds(level)) {
        expect(levelHref(id)).toBe(`/model-town-board/learn/${level.id}`);
      }
    }
    expect(levelHref("drive-straight")).toBe(
      "/model-town-board/play?level=drive-straight",
    );
  });

  it("skips what is done when finding where to continue", () => {
    const first = ALL_LEVELS[0]!;
    const saved = { learned: [learnedKey(first)], bestStars: {} };
    expect(nextLevel(saved).n).toBe(2);
    expect(levelAfter(first)?.n).toBe(2);
    expect(levelAfter(ALL_LEVELS[ALL_LEVELS.length - 1]!)).toBeUndefined();
    expect(levelBefore(first)).toBeUndefined();
    expect(levelBefore(ALL_LEVELS[1]!)).toBe(first);
  });

  it("marks each level done, next, open or locked", () => {
    const state = (id: string, saved: Parameters<typeof levelState>[1]) =>
      levelState(levelById(id) ?? ALL_LEVELS[Number(id) - 1]!, saved);
    // A first visit: level 1 is next, everything after is locked, the mock
    // test can be taken any time.
    expect(state("1", EMPTY)).toBe("next");
    expect(state("2", EMPTY)).toBe("locked");
    expect(state("mock-test", EMPTY)).toBe("open");
    expect(unitState(UNITS[0]!, EMPTY)).toBe("current");
    expect(unitState(UNITS[1]!, EMPTY)).toBe("locked");

    // Levels 1 to 9 done: 10 is next, 11 locked.
    const nine = {
      learned: COURSE_LEVELS.slice(0, 9).flatMap((l) => [
        learnedKey(l),
        ...(l.kind === "watch" ? [l.demo] : []),
      ]),
      bestStars: Object.fromEntries(
        COURSE_LEVELS.slice(0, 9).flatMap((l) =>
          l.kind === "drive" ? [[l.challenge, 1]] : [],
        ),
      ),
    };
    for (let n = 1; n <= 9; n++) expect(state(String(n), nine)).toBe("done");
    expect(state("10", nine)).toBe("next");
    expect(state("11", nine)).toBe("locked");
    expect(unitState(UNITS[0]!, nine)).toBe("done");

    // Skipped ahead to 14 and finished it: 10 still next, 11 to 13 open
    // behind, 15 open after it, 16 locked.
    const l14 = ALL_LEVELS[13]!;
    const skipped = {
      learned: [
        ...nine.learned,
        learnedKey(l14),
        ...(l14.kind === "watch" ? [l14.demo] : []),
      ],
      bestStars: {
        ...nine.bestStars,
        ...(l14.kind === "drive" ? { [l14.challenge]: 1 } : {}),
      },
    };
    expect(state("14", skipped)).toBe("done");
    expect(state("10", skipped)).toBe("next");
    for (const n of [11, 12, 13, 15])
      expect(state(String(n), skipped)).toBe("open");
    expect(state("16", skipped)).toBe("locked");

    // Everything done: nothing is next or locked.
    const all = {
      learned: [
        ...ROUTE_DEMOS.map((l) => l.id),
        ...COURSE_LEVELS.map((l) => learnedKey(l)),
      ],
      bestStars: Object.fromEntries(BOARD_CHALLENGES.map((c) => [c.id, 1])),
    };
    expect(COURSE_LEVELS.every((l) => levelState(l, all) === "done")).toBe(
      true,
    );
    expect(state("mock-test", all)).toBe("open");
  });

  it("never locks the level after a finished one", () => {
    for (const level of COURSE_LEVELS) {
      const saved = {
        learned: [
          learnedKey(level),
          ...(level.kind === "watch" ? [level.demo] : []),
        ],
        bestStars: level.kind === "drive" ? { [level.challenge]: 1 } : {},
      };
      const after = levelAfter(level);
      if (after) expect(levelState(after, saved)).not.toBe("locked");
    }
  });
});

describe("readiness and the weakest drive, with stars from the score", () => {
  const drives = COURSE_LEVELS.filter((l) => l.kind === "drive");
  const ids = drives.map((l) => (l.kind === "drive" ? l.challenge : ""));

  it("counts a driving level by its best stars, a third each", () => {
    const share = 1 / COURSE_LEVELS.length;
    // A pass also has the first drive done: that level counts in full.
    const one = { learned: [], bestStars: { [ids[0]!]: 3 } };
    expect(readiness(one)).toBe(Math.round(share * 2 * 100));
    // 2 stars (70% to 89%) is two thirds of the level
    const two = { learned: [], bestStars: { [ids[0]!]: 2 } };
    expect(readiness(two)).toBe(Math.round(share * (1 + 2 / 3) * 100));
  });

  it("is the fewest stars under three, then the lowest best score", () => {
    const [a, b, c] = ids;
    expect(
      weakestDrive({
        bestStars: { [a!]: 2, [b!]: 2, [c!]: 3 },
        bestScores: { [a!]: { score: 880 }, [b!]: { score: 710 } },
      })?.id,
    ).toBe(drives[1]!.id);
    expect(
      weakestDrive({
        bestStars: { [a!]: 1, [b!]: 2 },
        bestScores: { [a!]: { score: 650 }, [b!]: { score: 700 } },
      })?.id,
    ).toBe(drives[0]!.id);
    // a score kept from before ranks after one that has a score
    expect(
      weakestDrive({
        bestStars: { [a!]: 2, [b!]: 2 },
        bestScores: { [b!]: { score: 890 } },
      })?.id,
    ).toBe(drives[1]!.id);
    // every level on three stars: nothing to drive again
    expect(weakestDrive({ bestStars: { [a!]: 3, [b!]: 3 } })).toBeUndefined();
  });

  it("every driving level says what it teaches on its end card", () => {
    for (const level of drives) {
      if (level.kind !== "drive") continue;
      const point = drivePoint(challengeById(level.challenge)!);
      expect(point, level.id).toBeTruthy();
      expect(point, level.id).not.toMatch(/\u2014/);
    }
  });
});
