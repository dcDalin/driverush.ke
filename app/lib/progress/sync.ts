/**
 * Keeps a signed-in learner's progress on their account.
 *
 * localStorage stays the working copy (the stores, the offline board and the
 * pages that read keys directly all use it). This module:
 *   1. on sign-in, compares the phone and the account (`planSync`), brings
 *      the account's copy down where it wins, uploads the rest, and reloads
 *      the page once if the phone's copy changed, so every store reads it;
 *   2. while signed in, uploads any store whose saved value changed, every few
 *      seconds and when the page is hidden;
 *   3. on sign-out, clears the progress keys so the next person on the phone
 *      starts clean.
 *
 * Tracks (owner, 2026-11-30: one progress per pass): the board store is saved
 * on the track the learner chose, every other store on their own track. The
 * phone remembers which track its board copy is (`ACTIVE_TRACK_KEY`). When the
 * chosen track changes (the pass switcher, a new pass, another device), the
 * old board is saved to its track first, then the chosen track's board comes
 * down and the page reloads. A track whose pass has ended is read-only: its
 * board comes down but is never uploaded.
 */
import { listMyProgress, upsertMyProgress } from "~/database/progress/progress";
import { forgetMenus } from "~/lib/auth/menu-kept";
import { loadClient } from "~/lib/auth/session";
import { onUserEvent } from "~/lib/realtime/user-topic";

import { markFirstSync } from "./first-sync";
import {
  ACTIVE_TRACK_KEY,
  isTrackStore,
  LEGACY_KEY,
  PROGRESS_KEYS,
  PROGRESS_STORES,
  type ProgressStore,
  SYNCED_USER_KEY,
} from "./keys";
import { mergeStore } from "./merge";
import { noteProgressWritten, snapshotPageOpen } from "./snapshot";
import {
  fromRow,
  keepBoardSettings,
  planSync,
  sameValue,
  toRow,
} from "./sync-plan";

const PUSH_EVERY_MS = 5000;
/** Another phone's saves are pulled at most this often. */
const PULL_MIN_MS = 15_000;
/** Back on the tab after this long: pull, in case realtime missed something. */
const STALE_MS = 60_000;

/**
 * Makes the open stores read what was merged into localStorage, at a safe
 * moment: the board never mid-drive (it waits for the drive to end), a
 * theory lesson never while it is open.
 */
function refreshStores(stores: ProgressStore[]) {
  if (stores.includes("board")) {
    void import("~/lib/board-store").then(({ useBoardStore }) => {
      const now = useBoardStore.getState();
      if (now.phase !== "driving") {
        void useBoardStore.persist.rehydrate();
        return;
      }
      const stop = useBoardStore.subscribe((s) => {
        if (s.phase === "driving") return;
        stop();
        void useBoardStore.persist.rehydrate();
      });
    });
  }
  if (stores.includes("pelican"))
    void import("~/lib/pelican-store").then(({ usePelicanStore }) =>
      usePelicanStore.persist.rehydrate(),
    );
  if (stores.includes("theory"))
    void import("~/lib/lesson/theory-store").then(({ rehydrateTheory }) =>
      rehydrateTheory(),
    );
  if (stores.includes("board-lessons"))
    void import("~/lib/board/board-lesson-store").then((m) =>
      m.rehydrateBoardLessons(),
    );
  if (stores.includes("theory-drill"))
    void import("~/lib/theory-drill-store").then((m) =>
      m.useDrillStore.persist.rehydrate(),
    );
  if (stores.includes("signs3d"))
    void import("~/lib/signs-3d-store").then((m) =>
      m.useSigns3DStore.persist.rehydrate(),
    );
}

let activeFlush: (() => Promise<void>) | null = null;

/** Uploads anything not yet saved, and sends waiting practice events (before signing out). */
export async function flushProgress() {
  await activeFlush?.();
  const { flushEventsNow } = await import("./events/flush-triggers");
  await flushEventsNow();
}
const RELOADED_KEY = "driverush:sync-reloaded";

function readLocal(): Partial<Record<ProgressStore, string>> {
  const out: Partial<Record<ProgressStore, string>> = {};
  for (const store of PROGRESS_STORES) {
    const value = window.localStorage.getItem(PROGRESS_KEYS[store]);
    if (value != null) out[store] = value;
  }
  return out;
}

function readLegacy(): Partial<Record<ProgressStore, string>> {
  try {
    const byKey = JSON.parse(
      window.localStorage.getItem(LEGACY_KEY) ?? "{}",
    ) as Record<string, string>;
    const out: Partial<Record<ProgressStore, string>> = {};
    for (const store of PROGRESS_STORES) {
      const value = byKey[PROGRESS_KEYS[store]];
      if (typeof value === "string") out[store] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export type SyncResult = {
  reloading: boolean;
  downloaded: number;
  uploaded: number;
};

/** Which tracks this sync reads and writes. */
export type SyncTracks = {
  /** The learner's own track: every store but the board. */
  own: string;
  /** The chosen track: the board. */
  chosen: string;
  /** Whether the chosen track may be saved (its pass runs, or it is the own track). */
  writable: boolean;
};

/**
 * Starts syncing for this account. Returns a stop function, and calls
 * `onFirstSync` once the first comparison is done.
 */
export function startProgressSync(
  userId: string,
  tracks: SyncTracks,
  onFirstSync: (result: SyncResult) => void,
): () => void {
  let stopped = false;
  const pushed = new Map<ProgressStore, string>();
  let timer: number | undefined;
  const trackOf = (store: ProgressStore) =>
    isTrackStore(store) ? tracks.chosen : tracks.own;
  const mayUpload = (store: ProgressStore) =>
    !isTrackStore(store) || tracks.writable;

  async function upload(
    stores: ProgressStore[],
    values: Partial<Record<ProgressStore, string>>,
  ) {
    const rows = stores
      .filter((s) => values[s] != null && mayUpload(s))
      .map((store) => ({
        store,
        trackId: trackOf(store),
        ...toRow(values[store]!),
      }));
    if (rows.length === 0) return 0;
    const { error } = await upsertMyProgress(await loadClient(), userId, rows);
    if (error) throw new Error(error);
    for (const row of rows) pushed.set(row.store, values[row.store]!);
    return rows.length;
  }

  /**
   * Set while offline or after a failed save: another phone may have saved
   * meanwhile, so its copy is pulled and merged before this one is saved
   * over it.
   */
  let needsPull = false;

  async function pushChanges() {
    if (stopped || pulling) return;
    if (needsPull) {
      needsPull = false;
      await pullAndMerge({ force: true });
      return;
    }
    const local = readLocal();
    const changed = PROGRESS_STORES.filter(
      (s) => local[s] != null && pushed.get(s) !== local[s],
    );
    try {
      await upload(changed, local);
    } catch {
      // Offline or a hiccup: the next round pulls first, then tries again.
      needsPull = true;
    }
  }

  async function firstSync() {
    const sameUser = window.localStorage.getItem(SYNCED_USER_KEY) === userId;
    const phoneTrack =
      window.localStorage.getItem(ACTIVE_TRACK_KEY) ?? tracks.own;
    const trackChanged = sameUser && phoneTrack !== tracks.chosen;

    // The phone's board belongs to another track (chosen elsewhere, or a new
    // pass): save it there first. A read-only track refuses it, which is fine.
    if (trackChanged) {
      const board = readLocal();
      const rows = PROGRESS_STORES.filter(
        (s) => isTrackStore(s) && board[s] != null,
      ).map((store) => ({
        store,
        trackId: phoneTrack,
        ...toRow(board[store]!),
      }));
      try {
        await upsertMyProgress(await loadClient(), userId, rows);
      } catch {
        // Kept on the phone's old copy only if offline; the account copy wins below.
      }
    }

    let saved: Awaited<ReturnType<typeof listMyProgress>>;
    try {
      saved = await listMyProgress(await loadClient());
    } catch {
      return; // Offline: the phone keeps working; the next sign-in syncs.
    }
    if (stopped) return;

    const cloud: Partial<Record<ProgressStore, string>> = {};
    for (const row of saved) {
      const store = row.store as ProgressStore;
      if (row.trackId !== trackOf(store)) continue;
      const value = fromRow(row.data);
      if (value != null) cloud[store] = value;
    }

    const alreadySyncing = Object.fromEntries(
      PROGRESS_STORES.map((s) => [
        s,
        sameUser && (!isTrackStore(s) || phoneTrack === tracks.chosen),
      ]),
    ) as Record<ProgressStore, boolean>;

    const plan = planSync({
      stores: PROGRESS_STORES,
      local: readLocal(),
      cloud,
      legacy: readLegacy(),
      alreadySyncing,
    });

    const phoneBefore = readLocal();
    for (const [store, value] of Object.entries(plan.writes) as [
      ProgressStore,
      string,
    ][]) {
      window.localStorage.setItem(
        PROGRESS_KEYS[store],
        trackChanged && store === "board"
          ? keepBoardSettings(value, phoneBefore.board)
          : value,
      );
    }
    // Opening a read-only track that never saved a board: start it empty,
    // never with another track's progress.
    if (trackChanged && !tracks.writable) {
      for (const store of PROGRESS_STORES) {
        if (isTrackStore(store) && cloud[store] == null)
          window.localStorage.removeItem(PROGRESS_KEYS[store]);
      }
    }
    window.localStorage.removeItem(LEGACY_KEY);
    window.localStorage.setItem(SYNCED_USER_KEY, userId);
    window.localStorage.setItem(ACTIVE_TRACK_KEY, tracks.chosen);

    const local = readLocal();
    for (const store of PROGRESS_STORES) {
      if (
        plan.actions[store] === "download" ||
        plan.actions[store] === "none" ||
        !mayUpload(store)
      ) {
        if (local[store] != null) pushed.set(store, local[store]!);
      }
    }
    const toUpload = PROGRESS_STORES.filter(
      (s) => plan.actions[s] === "upload" || plan.actions[s] === "merge",
    );
    let uploaded = 0;
    try {
      uploaded = await upload(toUpload, local);
    } catch {
      // Retried by the regular push.
    }

    // The stores already read the old values: reload once so they read the
    // new ones (and again each time the learner changes track).
    const phoneChanged = PROGRESS_STORES.some(
      (s) => phoneBefore[s] !== local[s],
    );
    const reloading =
      phoneChanged &&
      (trackChanged || !window.sessionStorage.getItem(RELOADED_KEY));
    const downloaded = PROGRESS_STORES.filter(
      (s) => plan.actions[s] === "download",
    ).length;
    // A learner page drew the account's data from its snapshot: what came
    // down is what it shows, so the stores re-read it in place, no reload
    // (a changed track still reloads: its board settings and livery).
    if (reloading && !trackChanged && snapshotPageOpen()) {
      onFirstSync({ reloading: false, downloaded, uploaded });
      refreshStores(PROGRESS_STORES.filter((s) => phoneBefore[s] !== local[s]));
      noteProgressWritten();
      markFirstSync(userId);
      return;
    }
    onFirstSync({ reloading, downloaded, uploaded });
    if (reloading) {
      window.sessionStorage.setItem(RELOADED_KEY, "1");
      window.location.reload();
      return;
    }
    noteProgressWritten();
    markFirstSync(userId);
  }

  /**
   * Another phone saved (realtime said so, the tab came back, the connection
   * came back): bring its copy in, merged with this phone's, and save the
   * merge if it adds anything.
   */
  let lastPull = Date.now();
  let pulling = false;
  let pullTimer: number | undefined;
  async function pullAndMerge({ force = false } = {}) {
    if (stopped) return;
    const wait = PULL_MIN_MS - (Date.now() - lastPull);
    if (pulling || (!force && wait > 0)) {
      // Too soon (or one is running): once, when the window ends, never dropped.
      if (pullTimer === undefined)
        pullTimer = window.setTimeout(
          () => {
            pullTimer = undefined;
            void pullAndMerge();
          },
          Math.max(wait, 1000),
        );
      return;
    }
    pulling = true;
    lastPull = Date.now();
    try {
      const saved = await listMyProgress(await loadClient());
      if (stopped) return;
      const local = readLocal();
      const changed: ProgressStore[] = [];
      const toUpload: ProgressStore[] = [];
      for (const row of saved) {
        const store = row.store as ProgressStore;
        if (!PROGRESS_STORES.includes(store) || row.trackId !== trackOf(store))
          continue;
        const cloud = fromRow(row.data);
        if (cloud == null || cloud === pushed.get(store)) continue;
        const mine = local[store];
        const merged = mine == null ? cloud : mergeStore(store, mine, cloud);
        if (mine == null || !sameValue(merged, mine)) {
          window.localStorage.setItem(PROGRESS_KEYS[store], merged);
          changed.push(store);
        }
        if (sameValue(merged, cloud)) pushed.set(store, merged);
        else toUpload.push(store);
      }
      if (changed.length > 0) {
        refreshStores(changed);
        noteProgressWritten();
      }
      await upload(toUpload, readLocal());
    } catch {
      // Offline: the next save pulls first.
      needsPull = true;
    } finally {
      pulling = false;
    }
  }

  let hiddenAt = 0;
  const onHide = () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      void pushChanges();
    } else if (hiddenAt && Date.now() - hiddenAt > STALE_MS) {
      void pullAndMerge();
    }
  };
  // Back online: what other phones saved meanwhile first, then this one's.
  const onOnline = () => void pullAndMerge({ force: true });
  const onOffline = () => {
    needsPull = true;
  };

  // This learner's other phones: a data-free message when one saves (their
  // own topic, shared with the notification bell).
  const stopListening = onUserEvent(userId, "progress", () => {
    // Wait for this phone's own save to settle, then look.
    window.setTimeout(() => void pullAndMerge(), 2000);
  });

  activeFlush = pushChanges;
  void firstSync().then(() => {
    if (stopped) return;
    timer = window.setInterval(() => void pushChanges(), PUSH_EVERY_MS);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
  });

  return () => {
    stopped = true;
    if (activeFlush === pushChanges) activeFlush = null;
    if (timer) window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", onHide);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    stopListening();
    window.clearTimeout(pullTimer);
  };
}

/** After sign-out: the phone keeps nothing of the account's progress. */
export function clearAccountProgress() {
  for (const key of Object.values(PROGRESS_KEYS))
    window.localStorage.removeItem(key);
  window.localStorage.removeItem(SYNCED_USER_KEY);
  window.localStorage.removeItem(ACTIVE_TRACK_KEY);
  window.sessionStorage.removeItem(RELOADED_KEY);
  forgetMenus();
}
