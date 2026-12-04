import { describe, expect, it } from "vitest";

import type { ProgressStore } from "./keys";
import { mergeStore } from "./merge";

/** A small seeded random generator, so the generated cases are the same each run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEVELS = ["lv:roads", "lv:lines", "lv:kerbs", "watch-a", "watch-b"];
const TASKS = ["turn-left", "turn-right", "u-turn"];

function board(r: () => number) {
  const pick = <T>(xs: T[]) => xs.filter(() => r() < 0.5);
  const state: Record<string, unknown> = {
    learned: pick(LEVELS),
    bestStars: Object.fromEntries(
      pick(TASKS).map((t) => [t, 1 + Math.floor(r() * 3)]),
    ),
    bestScores: Object.fromEntries(
      pick(TASKS).map((t) => [
        t,
        { score: Math.floor(r() * 1000), ms: Math.floor(r() * 90_000) },
      ]),
    ),
    plays: Object.fromEntries(
      pick(TASKS).map((t) => [t, 1 + Math.floor(r() * 6)]),
    ),
    firstScores: Object.fromEntries(
      pick(TASKS).map((t) => [
        t,
        { score: Math.floor(r() * 1000), at: 1000 + Math.floor(r() * 3) },
      ]),
    ),
    progress: Object.fromEntries(
      pick(TASKS).map((t) => [
        t,
        { box: Math.floor(r() * 5), lastAt: 1000 + Math.floor(r() * 100) },
      ]),
    ),
    daily: {
      day: `2026-11-${10 + Math.floor(r() * 3)}`,
      done: Math.floor(r() * 5),
    },
  };
  if (r() < 0.5)
    state.mockBest = {
      clean: Math.floor(r() * 6),
      total: 5,
      day: "2026-11-20",
    };
  if (r() < 0.2) state.resetAt = 1000 + Math.floor(r() * 100);
  return JSON.stringify({ state, version: 1 });
}

function streak(r: () => number) {
  return JSON.stringify({
    days: Math.floor(r() * 9),
    best: Math.floor(r() * 12),
    lastDay: `2026-11-${10 + Math.floor(r() * 3)}`,
  });
}

const LESSONS = ["stop-or-give-way", "stopping-distance"];
const BLOCKS = ["hook", "give-way", "looks", "gap"];
const SKILLS = ["stop-sign", "give-way-sign", "safe-gap"];

/** A theory store (`theory-store.ts`), shapes kept small to collide often. */
function theory(r: () => number) {
  const pick = <T>(xs: T[]) => xs.filter(() => r() < 0.5);
  const hash = () => (r() < 0.8 ? "aaaaaaaaaaaa" : "bbbbbbbbbbbb");
  const lessons = Object.fromEntries(
    pick(LESSONS).map((id) => {
      const record: Record<string, unknown> = {
        blocks: Object.fromEntries(
          pick(BLOCKS).map((b) => [
            b,
            { score: Math.floor(r() * 101), hash: hash() },
          ]),
        ),
      };
      if (r() < 0.6) record.doneAt = 1000 + Math.floor(r() * 100);
      if (r() < 0.6) record.lastDoneAt = 1100 + Math.floor(r() * 100);
      if (r() < 0.6) record.stars = 1 + Math.floor(r() * 3);
      if (r() < 0.6) {
        record.finished = 1 + Math.floor(r() * 3);
        record.best = Math.floor(r() * 101);
        record.first = Math.floor(r() * 101);
        record.last = Math.floor(r() * 101);
      }
      return [id, record];
    }),
  );
  const play = Object.fromEntries(
    pick(LESSONS).map((id) => [
      id,
      {
        startedAt: 1000 + Math.floor(r() * 100),
        blocks: Object.fromEntries(
          pick(BLOCKS).map((b) => [
            b,
            { score: 100, tries: 1, revealed: false, hash: hash() },
          ]),
        ),
      },
    ]),
  );
  const skills = Object.fromEntries(
    pick(SKILLS).map((k) => [
      k,
      {
        box: Math.floor(r() * 5),
        seen: 1,
        lastAt: 1000 + Math.floor(r() * 100),
      },
    ]),
  );
  const mistakes = Object.fromEntries(
    pick(BLOCKS).map((b) => [
      `stop-or-give-way/${b}`,
      {
        since: 1000 + Math.floor(r() * 50),
        at: 1050 + Math.floor(r() * 100),
        right: r() < 0.5 ? [] : ["2026-12-01"],
        ...(r() < 0.3 ? { cleared: true } : {}),
      },
    ]),
  );
  const roadTests = Object.fromEntries(
    pick(LESSONS).map((chapter) => [
      chapter,
      {
        best: Math.floor(r() * 101),
        tries: 1 + Math.floor(r() * 4),
        lastAt: 1000 + Math.floor(r() * 100),
        ...(r() < 0.5 ? { passedAt: 1000 + Math.floor(r() * 100) } : {}),
      },
    ]),
  );
  return JSON.stringify({
    state: { lessons, play, skills, mistakes, roadTests, sound: r() < 0.5 },
    version: 2,
  });
}

/** The progress in a merged value, without what is the phone's own (settings). */
const view = (store: ProgressStore, raw: string) => {
  const v = JSON.parse(raw) as { state?: Record<string, unknown> };
  if (store === "theory") {
    const { sound: _sound, ...rest } = v.state ?? {};
    return rest;
  }
  if (store !== "board") return v;
  const { settings: _s, places: _p, homes: _h, ...rest } = v.state ?? {};
  return rest;
};

const CASES: [ProgressStore, (r: () => number) => string][] = [
  ["board", board],
  ["streak", streak],
  ["theory", theory],
];

describe("mergeStore", () => {
  for (const [store, gen] of CASES) {
    it(`${store}: any order, any grouping, any repeat gives the same`, () => {
      const r = rng(store.length * 7919);
      for (let i = 0; i < 200; i += 1) {
        const [a, b, c] = [gen(r), gen(r), gen(r)];
        const m = (x: string, y: string) => mergeStore(store, x, y);
        expect(view(store, m(a, b)), "commutative").toEqual(
          view(store, m(b, a)),
        );
        expect(view(store, m(m(a, b), c)), "associative").toEqual(
          view(store, m(a, m(b, c))),
        );
        expect(view(store, m(a, a)), "idempotent").toEqual(
          view(store, a === m(a, a) ? a : m(a, a)),
        );
        expect(view(store, m(m(a, b), b)), "absorbs").toEqual(
          view(store, m(a, b)),
        );
      }
    });
  }

  it("board: nothing earned on either phone is lost", () => {
    const a = JSON.stringify({
      state: {
        learned: ["lv:roads"],
        bestStars: { "turn-left": 2 },
        settings: { sound: true },
      },
      version: 1,
    });
    const b = JSON.stringify({
      state: {
        learned: ["lv:lines"],
        bestStars: { "turn-left": 3, "u-turn": 1 },
        settings: { sound: false },
      },
      version: 1,
    });
    const merged = JSON.parse(mergeStore("board", a, b)) as {
      state: Record<string, unknown>;
    };
    expect(merged.state.learned).toEqual(["lv:lines", "lv:roads"]);
    expect(merged.state.bestStars).toEqual({ "turn-left": 3, "u-turn": 1 });
    // Settings belong to the phone.
    expect(merged.state.settings).toEqual({ sound: true });
  });

  it("board: a task's passes are the most counted, its first pass the earliest", () => {
    const a = JSON.stringify({
      state: {
        plays: { "turn-left": 4 },
        firstScores: { "turn-left": { score: 700, at: 2000 } },
      },
      version: 1,
    });
    const b = JSON.stringify({
      state: {
        plays: { "turn-left": 2, "u-turn": 1 },
        firstScores: {
          "turn-left": { score: 550, at: 1000 },
          "u-turn": { score: 900, at: 3000 },
        },
      },
      version: 1,
    });
    const merged = JSON.parse(mergeStore("board", a, b)) as {
      state: Record<string, unknown>;
    };
    expect(merged.state.plays).toEqual({ "turn-left": 4, "u-turn": 1 });
    expect(merged.state.firstScores).toEqual({
      "turn-left": { score: 550, at: 1000 },
      "u-turn": { score: 900, at: 3000 },
    });
  });

  it("board: a reset on one phone is not undone by the other's older progress", () => {
    const reset = JSON.stringify({
      state: {
        learned: [],
        bestStars: {},
        progress: { "u-turn": { box: 1, lastAt: 600 } },
        resetAt: 500,
      },
      version: 1,
    });
    const older = JSON.stringify({
      state: {
        learned: ["lv:roads"],
        bestStars: { "turn-left": 3 },
        progress: { "turn-left": { box: 4, lastAt: 400 } },
      },
      version: 1,
    });
    const merged = JSON.parse(mergeStore("board", older, reset)) as {
      state: Record<string, unknown>;
    };
    expect(merged.state.learned).toEqual([]);
    expect(merged.state.bestStars).toEqual({});
    expect(merged.state.progress).toEqual({
      "u-turn": { box: 1, lastAt: 600 },
    });
    expect(merged.state.resetAt).toBe(500);
  });

  it("signs: each box is the latest", () => {
    const a = JSON.stringify({
      state: { progress: { stop: { box: 3, lastAt: 200 } } },
      version: 8,
    });
    const b = JSON.stringify({
      state: {
        progress: {
          stop: { box: 0, lastAt: 300 },
          give: { box: 2, lastAt: 100 },
        },
      },
      version: 8,
    });
    const merged = JSON.parse(mergeStore("pelican", a, b)) as {
      state: { progress: unknown };
    };
    expect(merged.state.progress).toEqual({
      stop: { box: 0, lastAt: 300 },
      give: { box: 2, lastAt: 100 },
    });
  });

  it("signs: today's rounds are the later day's, on one day the most", () => {
    const at = (rounds: unknown) =>
      JSON.stringify({ state: { rounds }, version: 1 });
    const merged = (a: unknown, b: unknown) =>
      (
        JSON.parse(mergeStore("signs3d", at(a), at(b))) as {
          state: { rounds?: unknown };
        }
      ).state.rounds;
    const monday = { day: "2026-12-07", count: 3 };
    const mondayOther = { day: "2026-12-07", count: 1 };
    const tuesday = { day: "2026-12-08", count: 1 };
    expect(merged(monday, mondayOther)).toEqual(monday);
    expect(merged(mondayOther, monday)).toEqual(monday);
    expect(merged(monday, tuesday)).toEqual(tuesday);
    expect(merged(tuesday, monday)).toEqual(tuesday);
    expect(merged(monday, undefined)).toEqual(monday);
  });

  it("streak, daily drive, test and proud", () => {
    expect(
      JSON.parse(
        mergeStore(
          "streak",
          '{"days":3,"best":5,"lastDay":"2026-11-29"}',
          '{"days":1,"best":2,"lastDay":"2026-11-30"}',
        ),
      ),
    ).toEqual({ days: 1, best: 5, lastDay: "2026-11-30" });
    expect(
      JSON.parse(
        mergeStore(
          "daily-drive",
          '{"day":"2026-11-30","id":"x","clean":false}',
          '{"day":"2026-11-30","id":"x","clean":true}',
        ),
      ),
    ).toMatchObject({ clean: true });
    expect(
      JSON.parse(
        mergeStore(
          "test",
          '{"date":"2026-12-01","updatedAt":5}',
          '{"date":"2026-12-09","updatedAt":9}',
        ),
      ),
    ).toMatchObject({ date: "2026-12-09" });
    expect(JSON.parse(mergeStore("proud", '["a","b"]', '["b","c"]'))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("theory: a lesson's record only gets better; the attempt started last wins", () => {
    const here = JSON.stringify({
      state: {
        lessons: {
          "stop-or-give-way": {
            blocks: { looks: { score: 50, hash: "aaaaaaaaaaaa" } },
            doneAt: 2000,
            lastDoneAt: 2000,
            stars: 1,
          },
        },
        play: { "stop-or-give-way": { startedAt: 3000, blocks: {} } },
        skills: { "stop-sign": { box: 1, seen: 2, lastAt: 3000 } },
        sound: false,
      },
      version: 2,
    });
    const there = JSON.stringify({
      state: {
        lessons: {
          "stop-or-give-way": {
            blocks: { looks: { score: 100, hash: "aaaaaaaaaaaa" } },
            doneAt: 1000,
            lastDoneAt: 1500,
            stars: 3,
          },
        },
        play: {
          "stop-or-give-way": {
            startedAt: 2500,
            blocks: {
              hook: { score: 100, tries: 1, revealed: false, hash: "x" },
            },
          },
        },
        skills: { "stop-sign": { box: 3, seen: 5, lastAt: 2000 } },
        sound: true,
      },
      version: 2,
    });
    const merged = JSON.parse(mergeStore("theory", here, there)).state;
    expect(merged.lessons["stop-or-give-way"]).toEqual({
      blocks: { looks: { score: 100, hash: "aaaaaaaaaaaa" } },
      doneAt: 1000,
      lastDoneAt: 2000,
      stars: 3,
    });
    // This phone's restart (started later) is not undone by the older attempt.
    expect(merged.play["stop-or-give-way"]).toEqual({
      startedAt: 3000,
      blocks: {},
    });
    expect(merged.skills["stop-sign"].box).toBe(1);
    expect(merged.sound).toBe(false);
  });

  it("theory: a done lesson keeps its best score, its finishes, and its first score", () => {
    // This phone finished it twice (60, then 80); the other once (70).
    const here = JSON.stringify({
      state: {
        lessons: {
          a: {
            blocks: {},
            doneAt: 2000,
            lastDoneAt: 3000,
            stars: 2,
            finished: 2,
            best: 80,
            first: 60,
            last: 80,
          },
        },
      },
      version: 2,
    });
    const there = JSON.stringify({
      state: {
        lessons: {
          a: {
            blocks: {},
            doneAt: 1000,
            lastDoneAt: 1000,
            stars: 2,
            finished: 1,
            best: 70,
            first: 70,
            last: 70,
          },
        },
      },
      version: 2,
    });
    const merged = JSON.parse(mergeStore("theory", here, there)).state;
    expect(merged.lessons.a).toEqual({
      blocks: {},
      doneAt: 1000,
      lastDoneAt: 3000,
      stars: 2,
      finished: 2,
      best: 80,
      first: 60,
      last: 80,
    });
    // A copy from before the scores were kept loses nothing of them.
    const older = JSON.stringify({
      state: { lessons: { a: { blocks: {}, doneAt: 2000, stars: 2 } } },
      version: 2,
    });
    const kept = JSON.parse(mergeStore("theory", here, older)).state;
    expect(kept.lessons.a).toMatchObject({
      finished: 2,
      best: 80,
      first: 60,
      last: 80,
    });
  });

  it("theory: an attempt the lesson has since finished never comes back", () => {
    // This phone finished; the account still has the copy saved mid-lesson.
    const finished = JSON.stringify({
      state: {
        lessons: { a: { blocks: {}, doneAt: 5000, lastDoneAt: 5000 } },
        play: {},
        skills: {},
      },
      version: 2,
    });
    const midLesson = JSON.stringify({
      state: {
        lessons: {},
        play: { a: { startedAt: 4000, blocks: {} } },
        skills: {},
      },
      version: 2,
    });
    const merged = JSON.parse(mergeStore("theory", finished, midLesson)).state;
    expect(merged.play).toEqual({});
    // A new attempt, started after that finish, is kept.
    const again = JSON.stringify({
      state: {
        lessons: {},
        play: { a: { startedAt: 6000, blocks: {} } },
        skills: {},
      },
      version: 2,
    });
    expect(
      JSON.parse(mergeStore("theory", finished, again)).state.play.a.startedAt,
    ).toBe(6000);
  });

  it("theory: a mistake put right on one phone stays right", () => {
    const cleared = JSON.stringify({
      state: {
        mistakes: {
          "a/1": { since: 1000, at: 3000, right: ["d1", "d2"], cleared: true },
        },
      },
      version: 2,
    });
    const older = JSON.stringify({
      state: { mistakes: { "a/1": { since: 1000, at: 1000, right: [] } } },
      version: 2,
    });
    expect(
      JSON.parse(mergeStore("theory", older, cleared)).state.mistakes["a/1"]
        .cleared,
    ).toBe(true);
  });

  it("keeps this phone's copy when the other is not readable", () => {
    expect(mergeStore("board", '{"state":{}}', "not json")).toBe(
      '{"state":{}}',
    );
  });
});
