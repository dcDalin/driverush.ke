/**
 * The learner's snapshot (owner, 2026-12-05: fast first loads; the server
 * streams the account's data, the phone takes over). The learner's pages
 * (`/home`, `/learn`, `/theory`, the board's levels) used to draw "not
 * started" until the phone's stores were read after the page ran, and a
 * fresh phone waited for a sync that reloaded the page. Now:
 *
 *   1. Their loader streams the account's data (`snapshot.server.ts`): the
 *      pass and tracks, every store's saved progress, theory's lessons, a
 *      school invite. The page shows skeletons, then the real page, in the
 *      same response.
 *   2. The progress hooks (`useStoreString`, used by `useCourseProgress`,
 *      `useSignProgress`, `usePracticeStreak`, `useTestRecord`,
 *      `useDailyDrive`, `useTheoryProgress`; `useEntitlement` likewise) read
 *      the snapshot while the phone does not hold this learner's progress
 *      (the server, a fresh phone), and the phone once it does: the phone
 *      wins, as it always has.
 *   3. Moving between these pages asks the server nothing: their client
 *      loader builds the snapshot from the phone (`snapshot-phone.ts`), so
 *      it stays instant and works offline.
 *
 * With no snapshot around (every other page) the hooks read the phone as
 * before. The first sync on a page that drew the account's data needs no
 * reload (`snapshotPageOpen`): it tells the hooks (`noteProgressWritten`).
 */
import * as React from "react";

import type { LessonProgressRow } from "~/database/progress/theory";
import type { Entitlement, Track } from "~/database/types";

import { PROGRESS_KEYS, type ProgressStore, SYNCED_USER_KEY } from "./keys";

export type LearnerSnapshot = {
  userId: string;
  /** The account's (server) or this phone's own (a client loader). */
  from: "account" | "phone";
  entitlement: Entitlement | null;
  tracks: Track[];
  /** Each store's saved value (its localStorage string), for the tracks the app loads. */
  stores: Partial<Record<ProgressStore, string>>;
  /** Theory's lessons as the database counts them; null from the phone. */
  theoryLessons: LessonProgressRow[] | null;
  /** School invites waiting; null from the phone (asked separately). */
  invites: { id: string; school: string }[] | null;
};

const SnapshotContext = React.createContext<LearnerSnapshot | null>(null);

let openPages = 0;

/** Whether a page that drew the account's data is open (no reload needed). */
export function snapshotPageOpen(): boolean {
  return openPages > 0;
}

export function SnapshotProvider({
  value,
  children,
}: {
  value: LearnerSnapshot;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    openPages += 1;
    return () => {
      openPages -= 1;
    };
  }, []);
  return (
    <SnapshotContext.Provider value={value}>
      {children}
    </SnapshotContext.Provider>
  );
}

/** The page's snapshot, or null on pages without one. */
export function useLearnerSnapshot(): LearnerSnapshot | null {
  return React.useContext(SnapshotContext);
}

/** Said when sync wrote the phone's stores (same tab: no `storage` event). */
export const PROGRESS_WRITTEN = "driverush:progress-written";

export function noteProgressWritten() {
  if (
    typeof window !== "undefined" &&
    typeof window.dispatchEvent === "function"
  )
    window.dispatchEvent(new Event(PROGRESS_WRITTEN));
}

/** Store readers' subscription: other tabs, focus, and sync's writes. */
export function subscribeProgress(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("focus", onChange);
  window.addEventListener(PROGRESS_WRITTEN, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("focus", onChange);
    window.removeEventListener(PROGRESS_WRITTEN, onChange);
  };
}

/** Whether this phone holds this learner's progress (it has synced them). */
export function phoneHolds(userId: string): boolean {
  try {
    return window.localStorage.getItem(SYNCED_USER_KEY) === userId;
  } catch {
    return false;
  }
}

/** Whether the account's copy is the one to read now. */
export function readsAccount(snap: LearnerSnapshot | null): boolean {
  if (!snap || snap.from !== "account") return false;
  return typeof window === "undefined" || !phoneHolds(snap.userId);
}

function readPhone(store: ProgressStore): string {
  try {
    return window.localStorage.getItem(PROGRESS_KEYS[store]) ?? "";
  } catch {
    return "";
  }
}

/**
 * One store's saved value as a page reads it: `null` only on the server
 * with no snapshot (as before), `""` for nothing saved. The account's copy
 * while the phone does not hold this learner's progress, the phone's after.
 */
export function useStoreString(store: ProgressStore): string | null {
  const snap = useLearnerSnapshot();
  const getSnapshot = React.useCallback(
    () => (readsAccount(snap) ? (snap!.stores[store] ?? "") : readPhone(store)),
    [snap, store],
  );
  const getServerSnapshot = React.useCallback(
    () => (snap ? (snap.stores[store] ?? "") : null),
    [snap, store],
  );
  return React.useSyncExternalStore(
    subscribeProgress,
    getSnapshot,
    getServerSnapshot,
  );
}
