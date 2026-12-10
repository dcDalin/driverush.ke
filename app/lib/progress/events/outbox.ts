/**
 * The phone's queue of practice events (owner, 2026-11-30: offline first,
 * no sync engine). Events wait here, in IndexedDB, until they reach the
 * server; each has its own id and the server stores an id once, so sending
 * one twice (a lost answer, two tabs) changes nothing.
 *
 *   - Kept: up to 5,000 events, 60 days (a pass's length, the server's
 *     limit). When full, practice time and level opens go first; attempts
 *     and completions are kept.
 *   - Sent: the signed-in learner's own events only, 100 at a time, up to
 *     10 batches a go, in one tab at a time (a Web Lock). Accepted and
 *     refused-for-good ids leave the queue; the rest wait. A failure backs
 *     off from 30 seconds to 15 minutes; "too large" halves the batch.
 *   - A guest's events from this visit are claimed for their account when
 *     they sign in; a guest's events from earlier visits are dropped (the
 *     one-visit rule).
 *   - No IndexedDB (private mode, an old browser): a queue of 300 in
 *     localStorage instead.
 *
 * Loaded on demand (`emit.ts`, the flush triggers), never in the first paint.
 */
import {
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  openDB,
  type StoreNames,
} from "idb";

import type { TypedSupabaseClient } from "~/database/types";

import { CATALOG_HASH, LEVEL_REVISIONS } from "../catalog-revisions.gen";
import { PROGRESS_LIMITS } from "../limits";
import { type QueuedEvent, SPILL_KEY } from "./emit";

export const OUTBOX_CAP = 5_000;
export const FALLBACK_CAP = 300;
export const BATCH = 100;
export const BATCHES_PER_FLUSH = 10;
export const BACKOFF_MIN_MS = 30_000;
export const BACKOFF_MAX_MS = 15 * 60_000;
const MAX_AGE_MS = PROGRESS_LIMITS.eventMaxAgeDays * 86_400_000;
const FALLBACK_KEY = "driverush:outbox";
/** Dropped first when the queue is full. */
const LOW_VALUE = new Set([
  "practice_time",
  "level_started",
  "paywall_seen",
  "offer_shown",
]);

/** An event as kept: the phone's version, the device, the level's revision. */
export type StoredEvent = QueuedEvent & {
  app: string;
  device: string;
  rev?: number;
};

type Meta = {
  device: string;
  /** No flush before this time (ms). */
  retryAt: number;
  /** The last wait, doubled on each failure. */
  backoff: number;
  batch: number;
};

type OutboxDB = {
  events: { key: string; value: StoredEvent; indexes: { at: number } };
  meta: { key: string; value: Meta };
} & DBSchema;

let dbPromise: Promise<IDBPDatabase<OutboxDB> | null> | null = null;

/** The database, or null where IndexedDB is missing or blocked. */
function db(): Promise<IDBPDatabase<OutboxDB> | null> {
  dbPromise ??= (async () => {
    if (typeof indexedDB === "undefined") return null;
    try {
      return await openDB<OutboxDB>("driverush-outbox", 1, {
        upgrade(d) {
          const events = d.createObjectStore("events", { keyPath: "id" });
          events.createIndex("at", "at");
          d.createObjectStore("meta");
        },
        // iOS drops the connection when the app goes to the background
        // ("Connection to Indexed Database server lost"): the next use
        // opens it again instead of failing on the dead one for good.
        terminated() {
          dbPromise = null;
        },
      });
    } catch {
      return null;
    }
  })();
  return dbPromise;
}

/**
 * A read in a transaction of its own. idb's shortcuts (`d.get`, `d.getAll`)
 * never listen to a read's `done`, which idb makes for every transaction:
 * when iOS aborts the transaction (the page sent to the background), that
 * promise rejected with no one listening, an unhandled "AbortError" in
 * error tracking. The read itself still fails to its caller, which retries.
 */
async function read<S extends StoreNames<OutboxDB>, T>(
  d: IDBPDatabase<OutboxDB>,
  store: S,
  run: (tx: IDBPTransaction<OutboxDB, [S], "readonly">) => Promise<T>,
): Promise<T> {
  const tx = d.transaction(store, "readonly");
  tx.done.catch(() => undefined);
  return run(tx);
}

/** For tests: forget the open database (a fresh fake-indexeddb). */
export function resetOutboxForTests() {
  dbPromise = null;
}

function freshMeta(): Meta {
  return {
    device: crypto.randomUUID(),
    retryAt: 0,
    backoff: 0,
    batch: BATCH,
  };
}

async function readMeta(): Promise<Meta> {
  const d = await db();
  if (!d) {
    try {
      return {
        ...freshMeta(),
        ...(JSON.parse(
          window.localStorage.getItem(`${FALLBACK_KEY}:meta`) ?? "{}",
        ) as Partial<Meta>),
      };
    } catch {
      return freshMeta();
    }
  }
  const meta = await read(d, "meta", (tx) => tx.store.get("meta"));
  if (meta) return meta;
  const fresh = freshMeta();
  await d.put("meta", fresh, "meta");
  return fresh;
}

async function writeMeta(meta: Meta) {
  const d = await db();
  if (d) await d.put("meta", meta, "meta");
  else
    try {
      window.localStorage.setItem(`${FALLBACK_KEY}:meta`, JSON.stringify(meta));
    } catch {
      // Nowhere to keep it: the next flush starts fresh.
    }
}

function readFallback(): StoredEvent[] {
  try {
    return JSON.parse(
      window.localStorage.getItem(FALLBACK_KEY) ?? "[]",
    ) as StoredEvent[];
  } catch {
    return [];
  }
}

function writeFallback(events: StoredEvent[]) {
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(events));
  } catch {
    // Full: the oldest were already trimmed; nothing more to do.
  }
}

/** Keeps the queue under its cap: the oldest low-value events go first. */
export function trimToCap<T extends { kind: string; at: number }>(
  events: T[],
  cap: number,
): T[] {
  if (events.length <= cap) return events;
  const byAge = [...events].sort((a, b) => a.at - b.at);
  const drop = new Set<T>();
  for (const e of byAge) {
    if (events.length - drop.size <= cap) break;
    if (LOW_VALUE.has(e.kind)) drop.add(e);
  }
  for (const e of byAge) {
    if (events.length - drop.size <= cap) break;
    drop.add(e);
  }
  return events.filter((e) => !drop.has(e));
}

async function allEvents(): Promise<StoredEvent[]> {
  const d = await db();
  return d ? read(d, "events", (tx) => tx.store.getAll()) : readFallback();
}

async function removeEvents(ids: readonly string[]) {
  if (ids.length === 0) return;
  const d = await db();
  if (!d) {
    const gone = new Set(ids);
    writeFallback(readFallback().filter((e) => !gone.has(e.id)));
    return;
  }
  const tx = d.transaction("events", "readwrite");
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

async function putEvents(events: StoredEvent[]) {
  const d = await db();
  if (!d) {
    const byId = new Map(readFallback().map((e) => [e.id, e]));
    for (const e of events) byId.set(e.id, e);
    writeFallback(trimToCap([...byId.values()], FALLBACK_CAP));
    return;
  }
  const tx = d.transaction("events", "readwrite");
  await Promise.all([...events.map((e) => tx.store.put(e)), tx.done]);
}

/** Keeps events: stamps them, adds them, trims old and over-cap ones. */
export async function addEvents(events: readonly QueuedEvent[]) {
  if (events.length === 0) return;
  const { device } = await readMeta();
  await putEvents(
    events.map((e) => ({
      ...e,
      app: CATALOG_HASH,
      device,
      ...(e.level && LEVEL_REVISIONS[e.level]
        ? { rev: LEVEL_REVISIONS[e.level] }
        : {}),
    })),
  );
  await tidy();
}

/** Drops events too old for the server and trims to the cap. */
async function tidy(now = Date.now()) {
  const all = await allEvents();
  const old = all.filter((e) => e.at < now - MAX_AGE_MS).map((e) => e.id);
  await removeEvents(old);
  const left = all.filter((e) => e.at >= now - MAX_AGE_MS);
  const kept = new Set(trimToCap(left, OUTBOX_CAP).map((e) => e.id));
  await removeEvents(left.filter((e) => !kept.has(e.id)).map((e) => e.id));
}

/** Moves events spilled to localStorage on page hide into the queue. */
export async function takeSpill() {
  let spilled: QueuedEvent[] = [];
  try {
    spilled = JSON.parse(
      window.localStorage.getItem(SPILL_KEY) ?? "[]",
    ) as QueuedEvent[];
  } catch {
    spilled = [];
  }
  window.localStorage.removeItem(SPILL_KEY);
  await addEvents(spilled);
}

/**
 * At sign-in: this visit's guest events become the learner's (on their own
 * track); a guest's events from earlier visits are dropped.
 */
export async function claimGuestEvents(userId: string, visit: string) {
  const guests = (await allEvents()).filter((e) => e.user === null);
  const mine = guests.filter((e) => e.visit === visit);
  await removeEvents(guests.filter((e) => e.visit !== visit).map((e) => e.id));
  await putEvents(mine.map((e) => ({ ...e, user: userId, track: null })));
}

/** How many of this learner's events wait. */
export async function pendingCount(userId: string) {
  return (await allEvents()).filter((e) => e.user === userId).length;
}

type SendAnswer = {
  accepted?: string[];
  rejected?: { id: string; reason: string }[];
  retry_after_s?: number | null;
};

export type FlushResult =
  | { state: "empty" }
  | { state: "waiting"; until: number }
  | { state: "busy" }
  | { state: "sent"; sent: number; left: number }
  | { state: "failed"; retryAt: number };

/** What goes over the wire: the server's names, nothing it does not need. */
function wire(e: StoredEvent) {
  return {
    id: e.id,
    kind: e.kind,
    at: e.at,
    track: e.track,
    level: e.level,
    challenge: e.challenge,
    sign: e.sign,
    rev: e.rev,
    payload: e.payload ?? {},
    app: e.app,
    device: e.device,
    session: e.visit === "none" ? undefined : e.visit,
    guest: e.guest,
    user: e.user,
  };
}

async function withLock<T>(run: () => Promise<T>): Promise<T | null> {
  const locks = (
    navigator as {
      locks?: {
        request: (
          name: string,
          options: { ifAvailable: boolean },
          cb: (lock: unknown) => Promise<T | null>,
        ) => Promise<T | null>;
      };
    }
  ).locks;
  if (!locks) return run();
  return locks.request("driverush-outbox", { ifAvailable: true }, (lock) =>
    lock ? run() : Promise.resolve(null),
  );
}

/**
 * Sends this learner's waiting events. Decides by the answer, not by
 * `navigator.onLine` (which a captive portal fools).
 */
export async function flushEvents(
  client: TypedSupabaseClient,
  userId: string,
  { now = () => Date.now(), force = false } = {},
): Promise<FlushResult> {
  await takeSpill();
  const result = await withLock(async (): Promise<FlushResult> => {
    const meta = await readMeta();
    if (!force && meta.retryAt > now())
      return { state: "waiting", until: meta.retryAt };
    let sent = 0;
    for (let round = 0; round < BATCHES_PER_FLUSH; round += 1) {
      const mine = (await allEvents())
        .filter((e) => e.user === userId)
        .sort((a, b) => a.at - b.at);
      if (mine.length === 0)
        return sent ? { state: "sent", sent, left: 0 } : { state: "empty" };
      const batch = mine.slice(0, meta.batch);
      const { data, error } = await client.rpc("record_learner_events", {
        p_sent_at: new Date(now()).toISOString(),
        p_events: batch.map(wire) as never,
      });
      if (error) {
        if (error.message?.includes("batch_too_large") && meta.batch > 1) {
          meta.batch = Math.max(1, Math.floor(meta.batch / 2));
          await writeMeta(meta);
          continue;
        }
        meta.backoff = Math.min(
          BACKOFF_MAX_MS,
          Math.max(BACKOFF_MIN_MS, meta.backoff * 2),
        );
        meta.retryAt = now() + meta.backoff;
        await writeMeta(meta);
        return { state: "failed", retryAt: meta.retryAt };
      }
      const answer = (data ?? {}) as SendAnswer;
      const done = [
        ...(answer.accepted ?? []),
        // Refused for good (bad, too old, an ended pass, no account): never again.
        ...(answer.rejected ?? []).map((r) => r.id),
      ];
      await removeEvents(done);
      sent += answer.accepted?.length ?? 0;
      meta.backoff = 0;
      meta.retryAt = answer.retry_after_s
        ? now() + answer.retry_after_s * 1000
        : 0;
      if (meta.batch < BATCH) meta.batch = Math.min(BATCH, meta.batch * 2);
      await writeMeta(meta);
      if (answer.retry_after_s || done.length === 0) {
        return { state: "sent", sent, left: mine.length - done.length };
      }
    }
    return {
      state: "sent",
      sent,
      left: (await allEvents()).filter((e) => e.user === userId).length,
    };
  });
  return result ?? { state: "busy" };
}

/** At sign-out: a new device id, so the next person is not linked to this one. */
export async function rotateDevice() {
  const meta = await readMeta();
  await writeMeta({ ...meta, device: crypto.randomUUID() });
}
