/**
 * Two copies of a saved store, one from this phone and one from the account
 * (saved by another phone), made into one (owner, 2026-11-30: the same
 * learner on several devices loses nothing). Every rule is a union, the best
 * or the latest by its own time, so the order of merging never matters and
 * merging twice changes nothing (commutative, associative, idempotent:
 * `merge.test.ts` checks it):
 *
 *   board    levels read: union; best stars, scores, mock test: the best;
 *            times each task was passed: the most; its first pass: the
 *            earliest;
 *            each task's review box: the latest; today's count: that day's
 *            most; places and settings: this phone's.
 *   signs    each sign's box: the latest (pelican, 3D); today's rounds:
 *            the later day's, on the same day the most; a run in progress
 *            and settings: this phone's.
 *   streak   the latest day; on the same day the most days; best: the most.
 *   daily    the latest day; on the same day a clean pass wins.
 *   test     the latest change (`updatedAt`); a result beats none.
 *   proud    union.
 *   theory   each lesson's record: each block's best, the first and last
 *            finish, the best stars, the best score and the most finishes
 *            (the first score the lowest, the last the highest); the attempt in progress started last,
 *            unless it started before the lesson's last finish (ended);
 *            each skill's box the latest; each mistake as last changed;
 *            each road test its best, most tries, first pass, last try;
 *            sound: this phone's.
 *
 * A reset (`resetAt`) is a floor: what the newer reset cleared is not brought
 * back from the other copy. Untimed things (levels read, best stars) then
 * come from the copy with the newer reset only; timed ones (review boxes)
 * from both, if after the reset.
 */
import { mergeRounds } from "~/lib/signs/limits";

import type { ProgressStore } from "./keys";

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : 0;
const str = (v: unknown) => (typeof v === "string" ? v : "");

function union(a: unknown, b: unknown): unknown[] {
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const v of [
    ...(Array.isArray(a) ? a : []),
    ...(Array.isArray(b) ? b : []),
  ]) {
    const key = JSON.stringify(v);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  // Order-free: a stable order by value.
  return out.sort((x, y) =>
    JSON.stringify(x) < JSON.stringify(y)
      ? -1
      : JSON.stringify(x) > JSON.stringify(y)
        ? 1
        : 0,
  );
}

/** Per key: the value `pick` prefers (it must be order-free). */
function byKey(
  a: unknown,
  b: unknown,
  pick: (x: unknown, y: unknown) => unknown,
): Obj {
  const out: Obj = {};
  const x = isObj(a) ? a : {};
  const y = isObj(b) ? b : {};
  for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (!(key in y)) out[key] = x[key];
    else if (!(key in x)) out[key] = y[key];
    else out[key] = pick(x[key], y[key]);
  }
  return out;
}

/** The greater by `rank`; on a tie the greater as text (so either order agrees). */
function best(x: unknown, y: unknown, rank: (v: unknown) => number[]): unknown {
  const rx = rank(x);
  const ry = rank(y);
  for (let i = 0; i < Math.max(rx.length, ry.length); i += 1) {
    if ((rx[i] ?? 0) !== (ry[i] ?? 0))
      return (rx[i] ?? 0) > (ry[i] ?? 0) ? x : y;
  }
  return JSON.stringify(x) >= JSON.stringify(y) ? x : y;
}

/** Review boxes: the latest by `lastAt`, none from before the reset. */
function boxes(a: unknown, b: unknown, resetAt: number): Obj {
  const merged = byKey(a, b, (x, y) =>
    best(x, y, (v) => [num(isObj(v) ? v.lastAt : 0)]),
  );
  if (!resetAt) return merged;
  return Object.fromEntries(
    Object.entries(merged).filter(
      ([, v]) => num(isObj(v) ? v.lastAt : 0) >= resetAt,
    ),
  );
}

function mergeBoard(local: Obj, cloud: Obj): Obj {
  const resetAt = Math.max(num(local.resetAt), num(cloud.resetAt));
  // A newer reset on one side: the other side's untimed progress is older.
  const lr = num(local.resetAt);
  const cr = num(cloud.resetAt);
  const fromL = lr >= cr;
  const fromC = cr >= lr;
  const side = (o: Obj, keep: boolean, key: string) =>
    keep ? o[key] : undefined;
  const out: Obj = { ...cloud, ...local };
  out.learned = union(
    side(local, fromL, "learned"),
    side(cloud, fromC, "learned"),
  );
  out.bestStars = byKey(
    side(local, fromL, "bestStars"),
    side(cloud, fromC, "bestStars"),
    (x, y) => Math.max(num(x), num(y)),
  );
  out.bestScores = byKey(
    side(local, fromL, "bestScores"),
    side(cloud, fromC, "bestScores"),
    (x, y) => best(x, y, (v) => (isObj(v) ? [num(v.score), -num(v.ms)] : [0])),
  );
  out.plays = byKey(
    side(local, fromL, "plays"),
    side(cloud, fromC, "plays"),
    (x, y) => Math.max(num(x), num(y)),
  );
  out.firstScores = byKey(
    side(local, fromL, "firstScores"),
    side(cloud, fromC, "firstScores"),
    (x, y) => best(x, y, (v) => (isObj(v) ? [-num(v.at), num(v.score)] : [0])),
  );
  const mockL = side(local, fromL, "mockBest");
  const mockC = side(cloud, fromC, "mockBest");
  out.mockBest =
    mockL && mockC
      ? best(mockL, mockC, (v) =>
          isObj(v)
            ? [num(v.clean), -num(v.total), Date.parse(str(v.day)) || 0]
            : [0],
        )
      : (mockL ?? mockC);
  if (out.mockBest === undefined) delete out.mockBest;
  out.progress = boxes(local.progress, cloud.progress, resetAt);
  const dl = local.daily;
  const dc = cloud.daily;
  if (isObj(dl) && isObj(dc)) {
    out.daily =
      str(dl.day) === str(dc.day)
        ? { day: dl.day, done: Math.max(num(dl.done), num(dc.done)) }
        : str(dl.day) > str(dc.day)
          ? dl
          : dc;
  }
  if (resetAt) out.resetAt = resetAt;
  // Only what either copy has: an empty field neither saved is no change.
  for (const key of [
    "learned",
    "bestStars",
    "bestScores",
    "plays",
    "firstScores",
    "progress",
  ]) {
    if (!(key in local) && !(key in cloud)) delete out[key];
  }
  return out;
}

function mergeSigns(local: Obj, cloud: Obj): Obj {
  const resetAt = Math.max(num(local.resetAt), num(cloud.resetAt));
  const out: Obj = { ...cloud, ...local };
  if ("progress" in local || "progress" in cloud)
    out.progress = boxes(local.progress, cloud.progress, resetAt);
  if ("rounds" in local || "rounds" in cloud) {
    const rounds = mergeRounds(local.rounds, cloud.rounds);
    if (rounds) out.rounds = rounds;
    else delete out.rounds;
  }
  if (resetAt) out.resetAt = resetAt;
  return out;
}

/** A zustand store's saved value: `{ state, version }`. */
function zustand(local: Obj, cloud: Obj, merge: (l: Obj, c: Obj) => Obj): Obj {
  return {
    ...cloud,
    ...local,
    state: merge(
      isObj(local.state) ? local.state : {},
      isObj(cloud.state) ? cloud.state : {},
    ),
    version: Math.max(num(local.version), num(cloud.version)),
  };
}

/**
 * Theory: each lesson's record only gets better (each block's best, the
 * first finish, the last finish, the best stars); the attempt in progress
 * at a lesson is the one started last; each skill's box the latest (as a
 * sign's); the sound switch is this phone's.
 */
function mergeTheory(local: Obj, cloud: Obj): Obj {
  const out: Obj = { ...cloud, ...local };
  if ("lessons" in local || "lessons" in cloud) {
    out.lessons = byKey(local.lessons, cloud.lessons, (x, y) => {
      const a = isObj(x) ? x : {};
      const b = isObj(y) ? y : {};
      const first = [num(a.doneAt), num(b.doneAt)].filter((v) => v > 0);
      const record: Obj = {
        blocks: byKey(a.blocks, b.blocks, (p, q) =>
          best(p, q, (v) => [num(isObj(v) ? v.score : 0)]),
        ),
      };
      if (first.length) record.doneAt = Math.min(...first);
      const last = Math.max(num(a.lastDoneAt), num(b.lastDoneAt));
      if (last) record.lastDoneAt = last;
      const stars = Math.max(num(a.stars), num(b.stars));
      if (stars) record.stars = stars;
      // The scores a done lesson's cover shows (revise and redo, owner
      // 2026-12-03): the best and the most finishes. Like every rule here
      // they ignore the order copies meet in, so the first score is the
      // lowest (redoing only raises the best, so a first go is the lowest;
      // "from 60% the first time to 80% now" never runs backwards) and the
      // last the highest.
      const most = (
        key: "finished" | "best" | "last",
        pick: typeof Math.max,
      ) => {
        const values = [a[key], b[key]].filter(
          (v): v is number => typeof v === "number",
        );
        if (values.length) record[key] = pick(...values);
      };
      most("finished", Math.max);
      most("best", Math.max);
      most("last", Math.max);
      const firsts = [a.first, b.first].filter(
        (v): v is number => typeof v === "number",
      );
      if (firsts.length) record.first = Math.min(...firsts);
      return record;
    });
  }
  if ("play" in local || "play" in cloud) {
    out.play = byKey(local.play, cloud.play, (x, y) =>
      best(x, y, (v) =>
        isObj(v)
          ? [
              num(v.startedAt),
              Object.keys(isObj(v.blocks) ? v.blocks : {}).length,
            ]
          : [0],
      ),
    );
  }
  // An attempt started before the lesson's last finish has ended (one copy
  // saved it mid-lesson): it never comes back.
  if (isObj(out.play) && isObj(out.lessons)) {
    const lessons = out.lessons;
    out.play = Object.fromEntries(
      Object.entries(out.play).filter(([id, attempt]) => {
        const record = lessons[id];
        const last = isObj(record) ? num(record.lastDoneAt) : 0;
        return !last || num(isObj(attempt) ? attempt.startedAt : 0) > last;
      }),
    );
  }
  if ("skills" in local || "skills" in cloud) {
    out.skills = boxes(local.skills, cloud.skills, 0);
  }
  // Each road test: the best, the most tries, the first pass, the last try.
  if ("roadTests" in local || "roadTests" in cloud) {
    out.roadTests = byKey(local.roadTests, cloud.roadTests, (x, y) => {
      const a = isObj(x) ? x : {};
      const b = isObj(y) ? y : {};
      const passed = [num(a.passedAt), num(b.passedAt)].filter((v) => v > 0);
      return {
        best: Math.max(num(a.best), num(b.best)),
        tries: Math.max(num(a.tries), num(b.tries)),
        lastAt: Math.max(num(a.lastAt), num(b.lastAt)),
        ...(passed.length ? { passedAt: Math.min(...passed) } : {}),
      };
    });
  }
  // Each mistake as last changed (a clear keeps its time, so it holds).
  if ("mistakes" in local || "mistakes" in cloud) {
    out.mistakes = byKey(local.mistakes, cloud.mistakes, (x, y) =>
      best(x, y, (v) => [num(isObj(v) ? v.at : 0)]),
    );
  }
  return out;
}

function mergeStreak(l: Obj, c: Obj): Obj {
  const day = (o: Obj) => str(o.lastDay);
  const latest =
    day(l) === day(c)
      ? best(l, c, (v) => [num(isObj(v) ? v.days : 0)])
      : day(l) > day(c)
        ? l
        : c;
  return {
    ...(latest as Obj),
    best: Math.max(num(l.best), num(c.best), num(l.days), num(c.days)),
  };
}

function mergeDaily(l: Obj, c: Obj): Obj {
  if (str(l.day) !== str(c.day)) return str(l.day) > str(c.day) ? l : c;
  return best(l, c, (v) => [isObj(v) && v.clean === true ? 1 : 0]) as Obj;
}

function mergeTest(l: Obj, c: Obj): Obj {
  return best(l, c, (v) =>
    isObj(v) ? [num(v.updatedAt), v.result ? 1 : 0, v.date ? 1 : 0] : [0],
  ) as Obj;
}

/** One store's two saved values (localStorage text) made into one. */
export function mergeStore(
  store: ProgressStore,
  local: string,
  cloud: string,
): string {
  let l: unknown;
  let c: unknown;
  try {
    l = JSON.parse(local);
    c = JSON.parse(cloud);
  } catch {
    return local;
  }
  if (store === "proud") return JSON.stringify(union(l, c));
  if (!isObj(l) || !isObj(c)) return local;
  switch (store) {
    case "board":
      return JSON.stringify(zustand(l, c, mergeBoard));
    case "pelican":
    case "signs3d":
    case "theory-drill":
      return JSON.stringify(zustand(l, c, mergeSigns));
    case "streak":
      return JSON.stringify(mergeStreak(l, c));
    case "daily-drive":
      return JSON.stringify(mergeDaily(l, c));
    case "test":
      return JSON.stringify(mergeTest(l, c));
    case "theory":
    case "board-lessons":
      return JSON.stringify(zustand(l, c, mergeTheory));
  }
}
