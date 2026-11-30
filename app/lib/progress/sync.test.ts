/**
 * The progress sync against fake browser storage (no DOM): which track each
 * store is saved to, what a track change does to the phone's board, and what
 * a read-only (ended) track refuses. The database calls are mocks.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  listMyProgress,
  type ProgressRow,
  type ProgressUpload,
  upsertMyProgress,
} from "~/database/progress/progress";

import { ACTIVE_TRACK_KEY, PROGRESS_KEYS, SYNCED_USER_KEY } from "./keys";
import {
  flushProgress,
  startProgressSync,
  type SyncResult,
  type SyncTracks,
} from "./sync";

vi.mock("~/database/progress/progress", () => ({
  listMyProgress: vi.fn(),
  upsertMyProgress: vi.fn(),
}));
vi.mock("~/lib/auth/session", () => ({
  loadClient: vi.fn(async () => ({})),
}));

const USER = "user-1";
const OWN = "track-own";
const SCHOOL = "track-heltz";
/** Not exported by `sync.ts`: this tab already reloaded once after a sync. */
const RELOADED_KEY = "driverush:sync-reloaded";

function memory(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  };
}

let local: ReturnType<typeof memory>;
let session: ReturnType<typeof memory>;
let reload: ReturnType<typeof vi.fn>;
let stop: (() => void) | null = null;

const list = vi.mocked(listMyProgress);
const upsert = vi.mocked(upsertMyProgress);

beforeEach(() => {
  local = memory();
  session = memory();
  reload = vi.fn();
  vi.stubGlobal("window", {
    localStorage: local,
    sessionStorage: session,
    location: { reload },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  vi.stubGlobal("document", {
    visibilityState: "visible",
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  list.mockReset();
  upsert.mockReset();
  upsert.mockResolvedValue({ data: null, error: null });
});

afterEach(() => {
  stop?.();
  stop = null;
  vi.unstubAllGlobals();
});

const board = (done: string[], settings?: Record<string, unknown>) =>
  JSON.stringify({
    state: settings ? { done, settings } : { done },
    version: 1,
  });

const row = (
  store: ProgressRow["store"],
  trackId: string,
  value: string,
): ProgressRow => ({ store, trackId, data: { json: JSON.parse(value) } });

/** Runs the first sync and waits for its answer. */
function sync(tracks: SyncTracks, cloud: ProgressRow[] = []) {
  list.mockResolvedValue(cloud);
  return new Promise<SyncResult>((resolve) => {
    stop = startProgressSync(USER, tracks, resolve);
  });
}

/** Every row uploaded, in order. */
const uploaded = (): ProgressUpload[] => upsert.mock.calls.flatMap((c) => c[2]);

describe("the first sync on a phone", () => {
  it("uploads the board to the learner's own track on their first sign-in", async () => {
    local.setItem(PROGRESS_KEYS.board, board(["l1"]));
    const result = await sync({ own: OWN, chosen: OWN, writable: true });
    expect(uploaded()).toEqual([
      expect.objectContaining({ store: "board", trackId: OWN }),
    ]);
    expect(result.uploaded).toBe(1);
    expect(local.getItem(SYNCED_USER_KEY)).toBe(USER);
    expect(local.getItem(ACTIVE_TRACK_KEY)).toBe(OWN);
    expect(reload).not.toHaveBeenCalled();
  });

  it("saves every store but the board to the own track, whichever track is chosen", async () => {
    local.setItem(PROGRESS_KEYS.board, board(["l1"]));
    local.setItem(PROGRESS_KEYS.streak, '{"days":3}');
    local.setItem(PROGRESS_KEYS.pelican, '{"seen":1}');
    local.setItem(PROGRESS_KEYS.test, '{"date":"2027-01-01"}');
    local.setItem(SYNCED_USER_KEY, USER);
    local.setItem(ACTIVE_TRACK_KEY, SCHOOL);
    await sync({ own: OWN, chosen: SCHOOL, writable: true });
    const rows = uploaded();
    expect(rows.map((r) => r.store).sort()).toEqual([
      "board",
      "pelican",
      "streak",
      "test",
    ]);
    for (const r of rows)
      expect(r.trackId, r.store).toBe(r.store === "board" ? SCHOOL : OWN);
  });
});

describe("a phone whose board belongs to another track", () => {
  it("saves the old board to its old track first, then brings the chosen track's board down", async () => {
    const phoneBoard = board(["l1"], { sound: false });
    local.setItem(PROGRESS_KEYS.board, phoneBoard);
    local.setItem(PROGRESS_KEYS.streak, '{"days":3}');
    local.setItem(SYNCED_USER_KEY, USER);
    local.setItem(ACTIVE_TRACK_KEY, OWN);
    // This tab already reloaded once: a track change reloads again anyway.
    session.setItem(RELOADED_KEY, "1");

    const result = await sync({ own: OWN, chosen: SCHOOL, writable: true }, [
      row("board", OWN, board([])),
      row("board", SCHOOL, board(["l1", "l2", "l3"], { sound: true })),
      row("streak", OWN, '{"days":3}'),
    ]);

    const first = upsert.mock.calls[0]![2];
    expect(first).toEqual([
      expect.objectContaining({
        store: "board",
        trackId: OWN,
        data: { json: JSON.parse(phoneBoard) },
      }),
    ]);
    expect(upsert.mock.invocationCallOrder[0]).toBeLessThan(
      list.mock.invocationCallOrder[0]!,
    );
    // The school track's progress, with the phone's own sound setting.
    expect(JSON.parse(local.getItem(PROGRESS_KEYS.board)!)).toEqual({
      state: { done: ["l1", "l2", "l3"], settings: { sound: false } },
      version: 1,
    });
    expect(local.getItem(ACTIVE_TRACK_KEY)).toBe(SCHOOL);
    expect(result).toMatchObject({ reloading: true, downloaded: 1 });
    expect(reload).toHaveBeenCalledOnce();
    // The board that came down is not sent straight back.
    expect(uploaded().filter((r) => r.trackId === SCHOOL)).toEqual([]);
  });
});

describe("a track whose pass has ended (read-only)", () => {
  it("never uploads the board, but still saves the shared stores to the own track", async () => {
    local.setItem(PROGRESS_KEYS.board, board(["l1", "l2"]));
    local.setItem(PROGRESS_KEYS.streak, '{"days":4}');
    local.setItem(SYNCED_USER_KEY, USER);
    local.setItem(ACTIVE_TRACK_KEY, SCHOOL);

    await sync({ own: OWN, chosen: SCHOOL, writable: false }, [
      row("board", SCHOOL, board(["l1"])),
    ]);
    expect(uploaded()).toEqual([
      expect.objectContaining({ store: "streak", trackId: OWN }),
    ]);

    // Later changes: the regular push leaves the board alone too.
    upsert.mockClear();
    local.setItem(PROGRESS_KEYS.board, board(["l1", "l2", "l3"]));
    local.setItem(PROGRESS_KEYS.streak, '{"days":5}');
    await flushProgress();
    expect(uploaded()).toEqual([
      expect.objectContaining({ store: "streak", trackId: OWN }),
    ]);
  });

  it("starts empty when the ended track never saved a board, never with another track's", async () => {
    local.setItem(PROGRESS_KEYS.board, board(["l1", "l2"]));
    local.setItem(SYNCED_USER_KEY, USER);
    local.setItem(ACTIVE_TRACK_KEY, OWN);

    const result = await sync({ own: OWN, chosen: SCHOOL, writable: false }, [
      row("board", OWN, board(["l1", "l2"])),
    ]);
    expect(local.getItem(PROGRESS_KEYS.board)).toBeNull();
    expect(local.getItem(ACTIVE_TRACK_KEY)).toBe(SCHOOL);
    expect(uploaded().some((r) => r.trackId === SCHOOL)).toBe(false);
    expect(result.reloading).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });
});
