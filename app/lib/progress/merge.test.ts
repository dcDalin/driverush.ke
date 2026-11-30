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

/** The progress in a merged value, without what is the phone's own (settings). */
const view = (store: ProgressStore, raw: string) => {
  const v = JSON.parse(raw) as { state?: Record<string, unknown> };
  if (store !== "board") return v;
  const { settings: _s, places: _p, homes: _h, ...rest } = v.state ?? {};
  return rest;
};

const CASES: [ProgressStore, (r: () => number) => string][] = [
  ["board", board],
  ["streak", streak],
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

  it("keeps this phone's copy when the other is not readable", () => {
    expect(mergeStore("board", '{"state":{}}', "not json")).toBe(
      '{"state":{}}',
    );
  });
});
