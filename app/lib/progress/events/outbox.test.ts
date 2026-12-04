import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TypedSupabaseClient } from "~/database/types";

import type { QueuedEvent } from "./emit";
import { SPILL_KEY } from "./emit";
import {
  addEvents,
  BACKOFF_MIN_MS,
  claimGuestEvents,
  flushEvents,
  pendingCount,
  resetOutboxForTests,
  trimToCap,
} from "./outbox";

const NOW = Date.parse("2026-11-30T09:00:00Z");

/** localStorage, as a browser has it (the tests run in node). */
class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  clear() {
    this.items.clear();
  }
}
vi.stubGlobal("window", { localStorage: new MemoryStorage() });

function event(over: Partial<QueuedEvent> = {}): QueuedEvent {
  return {
    id: crypto.randomUUID(),
    kind: "task_attempt",
    at: NOW - 60_000,
    user: "u1",
    track: null,
    guest: false,
    visit: "v1",
    challenge: "turn-left",
    payload: { outcome: "passed" },
    ...over,
  };
}

type Answer = { data: unknown; error: { message: string } | null };

function client(answer: (events: { id: string }[]) => Answer) {
  const rpc = vi.fn(async (_name: string, args: { p_events: unknown }) =>
    answer(args.p_events as { id: string }[]),
  );
  return { db: { rpc } as unknown as TypedSupabaseClient, rpc };
}

const acceptAll = (events: { id: string }[]): Answer => ({
  data: { accepted: events.map((e) => e.id), rejected: [] },
  error: null,
});

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetOutboxForTests();
  window.localStorage.clear();
});

describe("the outbox", () => {
  it("keeps events, stamped, and sends only the signed-in learner's", async () => {
    await addEvents([
      event({ level: "kerbs", kind: "level_completed" }),
      event({ user: "someone-else" }),
    ]);
    const { db, rpc } = client(acceptAll);
    const result = await flushEvents(db, "u1", { now: () => NOW });
    expect(result).toEqual({ state: "sent", sent: 1, left: 0 });
    const sent = rpc.mock.calls[0]![1].p_events as Record<string, unknown>[];
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ level: "kerbs", rev: 1, user: "u1" });
    expect(sent[0]!.app).toMatch(/^[0-9a-f]{16}$/);
    expect(sent[0]!.device).toMatch(/^[0-9a-f-]{36}$/);
    expect(await pendingCount("someone-else")).toBe(1);
  });

  it("drops what the server refused for good and keeps what it put off", async () => {
    const [a, b, c] = [event(), event(), event()];
    await addEvents([a, b, c]);
    const { db } = client(() => ({
      data: {
        accepted: [a.id],
        rejected: [{ id: b.id, reason: "track_ended" }],
        retry_after_s: 600,
      },
      error: null,
    }));
    const result = await flushEvents(db, "u1", { now: () => NOW });
    expect(result).toEqual({ state: "sent", sent: 1, left: 1 });
    expect(await pendingCount("u1")).toBe(1);
    // Put off for ten minutes: no send before then.
    const again = await flushEvents(db, "u1", { now: () => NOW + 60_000 });
    expect(again).toEqual({ state: "waiting", until: NOW + 600_000 });
  });

  it("backs off after a failure, longer each time, and sends the same ids again", async () => {
    const e = event();
    await addEvents([e]);
    const down = client(() => ({
      data: null,
      error: { message: "fetch failed" },
    }));
    const first = await flushEvents(down.db, "u1", { now: () => NOW });
    expect(first).toEqual({ state: "failed", retryAt: NOW + BACKOFF_MIN_MS });
    expect(await flushEvents(down.db, "u1", { now: () => NOW + 1000 })).toEqual(
      {
        state: "waiting",
        until: NOW + BACKOFF_MIN_MS,
      },
    );
    const second = await flushEvents(down.db, "u1", {
      now: () => NOW + BACKOFF_MIN_MS,
    });
    expect(second).toEqual({
      state: "failed",
      retryAt: NOW + BACKOFF_MIN_MS + 2 * BACKOFF_MIN_MS,
    });
    const up = client(acceptAll);
    await flushEvents(up.db, "u1", { now: () => NOW, force: true });
    expect(up.rpc.mock.calls[0]![1].p_events).toEqual([
      expect.objectContaining({ id: e.id }),
    ]);
    expect(await pendingCount("u1")).toBe(0);
  });

  it("halves the batch when the server says it is too large", async () => {
    await addEvents(Array.from({ length: 4 }, () => event()));
    const sizes: number[] = [];
    const { db } = client((events) => {
      sizes.push(events.length);
      return events.length > 2
        ? { data: null, error: { message: "batch_too_large" } }
        : acceptAll(events);
    });
    await flushEvents(db, "u1", { now: () => NOW });
    // Halved from 100 until a batch fits, then everything goes.
    expect(sizes[0]).toBe(4);
    expect(sizes.filter((n) => n <= 2).length).toBeGreaterThan(0);
    expect(await pendingCount("u1")).toBe(0);
  });

  it("claims this visit's guest events at sign-in and drops older visits'", async () => {
    await addEvents([
      event({ user: null, guest: true, visit: "now", track: "t-other" }),
      event({ user: null, guest: true, visit: "before" }),
    ]);
    await claimGuestEvents("u1", "now");
    const { db, rpc } = client(acceptAll);
    await flushEvents(db, "u1", { now: () => NOW });
    const sent = rpc.mock.calls[0]![1].p_events as Record<string, unknown>[];
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ user: "u1", guest: true, track: null });
  });

  it("takes in events spilled to localStorage when the page went away", async () => {
    window.localStorage.setItem(SPILL_KEY, JSON.stringify([event()]));
    const { db } = client(acceptAll);
    expect(await flushEvents(db, "u1", { now: () => NOW })).toMatchObject({
      sent: 1,
    });
    expect(window.localStorage.getItem(SPILL_KEY)).toBeNull();
  });

  it("drops events older than the server takes", async () => {
    await addEvents([
      event({ at: Date.now() - 61 * 86_400_000 }),
      event({ at: Date.now() }),
    ]);
    expect(await pendingCount("u1")).toBe(1);
  });

  it("works from localStorage where IndexedDB is missing", async () => {
    // @ts-expect-error: a browser without IndexedDB
    globalThis.indexedDB = undefined;
    resetOutboxForTests();
    await addEvents([event(), event()]);
    expect(await pendingCount("u1")).toBe(2);
    const { db } = client(acceptAll);
    await flushEvents(db, "u1", { now: () => NOW });
    expect(await pendingCount("u1")).toBe(0);
  });
});

describe("trimToCap", () => {
  it("drops the oldest low-value events first, then the oldest", () => {
    const events = [
      { id: "a", kind: "task_attempt", at: 1 },
      { id: "b", kind: "practice_time", at: 2 },
      { id: "c", kind: "level_started", at: 3 },
      { id: "d", kind: "level_completed", at: 4 },
    ];
    expect(trimToCap(events, 3).map((e) => e.id)).toEqual(["a", "c", "d"]);
    expect(trimToCap(events, 1).map((e) => e.id)).toEqual(["d"]);
  });
});
