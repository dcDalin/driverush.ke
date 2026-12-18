import { describe, expect, it } from "vitest";

import {
  fromRow,
  keepBoardSettings,
  planSync,
  sameValue,
  toRow,
} from "./sync-plan";

const base = {
  stores: ["board", "streak"] as const,
  legacy: {},
  alreadySyncing: false,
};

describe("planSync", () => {
  it("uploads what only the phone has and downloads what only the account has", () => {
    const plan = planSync({
      ...base,
      local: { board: "a" },
      cloud: { streak: "s" },
    });
    expect(plan.actions).toEqual({ board: "upload", streak: "download" });
    expect(plan.writes).toEqual({ streak: "s" });
  });

  it("lets the account win on a phone's first sign-in", () => {
    const plan = planSync({
      ...base,
      local: { board: "guest" },
      cloud: { board: "saved" },
    });
    expect(plan.actions.board).toBe("download");
    expect(plan.writes.board).toBe("saved");
  });

  it("uploads the phone's newer copy once it is already syncing for the account", () => {
    const plan = planSync({
      ...base,
      alreadySyncing: true,
      local: { board: "newer" },
      cloud: { board: "older" },
    });
    expect(plan.actions.board).toBe("upload");
    expect(plan.writes).toEqual({});
  });

  it("uses progress set aside before accounts only when nothing else has it", () => {
    const plan = planSync({
      ...base,
      legacy: { board: "old", streak: "old" },
      local: {},
      cloud: { streak: "saved" },
    });
    expect(plan.actions).toEqual({ board: "upload", streak: "download" });
    expect(plan.writes).toEqual({ board: "old", streak: "saved" });
  });

  it("does nothing when both agree", () => {
    expect(
      planSync({ ...base, local: { board: "x" }, cloud: { board: "x" } })
        .actions.board,
    ).toBe("none");
  });
});

describe("planSync with an answer per store", () => {
  it("brings a new track's board down while the same account's streak uploads", () => {
    const plan = planSync({
      ...base,
      // The account is the same (streak already syncing); the board's track changed.
      alreadySyncing: { board: false, streak: true },
      local: { board: "old track", streak: "newer" },
      cloud: { board: "new track", streak: "older" },
    });
    expect(plan.actions).toEqual({ board: "download", streak: "upload" });
    expect(plan.writes).toEqual({ board: "new track" });
  });

  it("treats a store missing from the map as not yet syncing", () => {
    const plan = planSync({
      ...base,
      alreadySyncing: { streak: true },
      local: { board: "phone", streak: "phone" },
      cloud: { board: "account", streak: "account" },
    });
    expect(plan.actions).toEqual({ board: "download", streak: "upload" });
  });
});

describe("keepBoardSettings", () => {
  const board = (state: Record<string, unknown>) =>
    JSON.stringify({ state, version: 2 });

  it("keeps the phone's sound and quality on the track's board", () => {
    const next = board({ done: ["l1", "l2"], settings: { sound: true } });
    const current = board({ done: [], settings: { sound: false, hd: 1 } });
    expect(JSON.parse(keepBoardSettings(next, current))).toEqual({
      state: { done: ["l1", "l2"], settings: { sound: false, hd: 1 } },
      version: 2,
    });
  });

  it("adds the phone's settings to a track's board saved without any", () => {
    const next = board({ done: ["l1"] });
    const current = board({ settings: { sound: false } });
    expect(JSON.parse(keepBoardSettings(next, current)).state).toEqual({
      done: ["l1"],
      settings: { sound: false },
    });
  });

  it("takes the track's board as it is when the phone has no settings", () => {
    const next = board({ done: ["l1"], settings: { sound: true } });
    expect(keepBoardSettings(next, board({ done: [] }))).toBe(next);
  });

  it("takes the track's board as it is when the phone has no board", () => {
    const next = board({ done: ["l1"] });
    expect(keepBoardSettings(next, undefined)).toBe(next);
  });

  it("takes the track's board as it is when either copy is not JSON", () => {
    const next = board({ done: ["l1"] });
    expect(keepBoardSettings(next, "{not json")).toBe(next);
    expect(keepBoardSettings("{not json", board({ settings: {} }))).toBe(
      "{not json",
    );
  });

  it("takes the track's board as it is when it has no state", () => {
    const next = JSON.stringify({ version: 2 });
    expect(keepBoardSettings(next, board({ settings: { sound: false } }))).toBe(
      next,
    );
  });
});

describe("rows", () => {
  it("round-trip a persisted store exactly", () => {
    const raw = JSON.stringify({ state: { learned: ["a"] }, version: 3 });
    const row = toRow(raw);
    expect(row.version).toBe(3);
    expect(fromRow(row.data)).toBe(raw);
  });
  it("keep a value that is not JSON", () => {
    expect(fromRow(toRow("plain").data)).toBe("plain");
  });
});

describe("sameValue", () => {
  it("treats the database's reordered keys as the same progress", () => {
    expect(sameValue('{"days":4,"best":6}', '{"best":6,"days":4}')).toBe(true);
    expect(sameValue('{"a":{"y":1,"x":2}}', '{"a":{"x":2,"y":1}}')).toBe(true);
  });
  it("still tells different progress apart", () => {
    expect(sameValue('{"days":4}', '{"days":5}')).toBe(false);
    expect(sameValue("[1,2]", "[2,1]")).toBe(false);
  });
  it("keeps a reordered copy from looking like a change on sync", () => {
    const plan = planSync({
      stores: ["streak"],
      local: { streak: '{"days":4,"best":6}' },
      cloud: { streak: '{"best":6,"days":4}' },
      legacy: {},
      alreadySyncing: true,
    });
    expect(plan.actions.streak).toBe("none");
  });
});

describe("planSync on a second phone", () => {
  const board = (learned: string[]) =>
    JSON.stringify({ state: { learned, bestStars: {} }, version: 1 });

  it("merges when both phones practised: nothing is lost", () => {
    const plan = planSync({
      stores: ["board"],
      local: { board: board(["lv:roads"]) },
      cloud: { board: board(["lv:lines"]) },
      legacy: {},
      alreadySyncing: true,
    });
    expect(plan.actions.board).toBe("merge");
    expect(JSON.parse(plan.writes.board!).state.learned).toEqual([
      "lv:lines",
      "lv:roads",
    ]);
  });

  it("uploads when this phone has everything the account has, and more", () => {
    const plan = planSync({
      stores: ["board"],
      local: { board: board(["lv:lines", "lv:roads"]) },
      cloud: { board: board(["lv:lines"]) },
      legacy: {},
      alreadySyncing: true,
    });
    expect(plan.actions.board).toBe("upload");
    expect(plan.writes.board).toBeUndefined();
  });
});
