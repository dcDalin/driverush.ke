/**
 * The learner's progress, as the app keeps it in localStorage: one key per
 * store, each saved to the account as one `learner_progress` row. The row
 * names are fixed by the database (`learner_progress.store` CHECK).
 *
 * Settings that belong to the device (theme, install state, board quality)
 * are not progress and never leave the phone.
 */
export const PROGRESS_KEYS = {
  board: "driverush:board",
  pelican: "driverush:pelican",
  signs3d: "driverush:signs3d",
  streak: "driverush:streak",
  "daily-drive": "driverush:daily-drive",
  test: "driverush:test",
  proud: "driverush:proud",
} as const;

/**
 * Progress kept on the phone only, not yet saved to the account (the
 * database has no store for it yet): the theory lessons, while they are
 * built behind `VITE_THEORY`. Cleared with the rest on a new guest visit.
 */
export const PHONE_PROGRESS_KEYS = {
  theory: "driverush:theory",
} as const;

export type ProgressStore = keyof typeof PROGRESS_KEYS;

export const PROGRESS_STORES = Object.keys(PROGRESS_KEYS) as ProgressStore[];

/**
 * The stores kept once per track (owner, 2026-11-30: one progress per pass),
 * as `private.track_stores()` in the database: the board course, with its
 * levels and mock tests. Every other store stays on the learner's own track.
 */
export const TRACK_STORES: readonly ProgressStore[] = ["board"];

export function isTrackStore(store: ProgressStore): boolean {
  return TRACK_STORES.includes(store);
}

/** Progress found on the phone the first time accounts were on, kept for the learner's first sign-in. */
export const LEGACY_KEY = "driverush:legacy-progress";
/** Marks that this phone has seen accounts on (so old progress was set aside once). */
export const ACCOUNTS_SEEN_KEY = "driverush:accounts-seen";
/** The account this phone's progress belongs to (set while signed in). */
export const SYNCED_USER_KEY = "driverush:synced-user";
/** The track this phone's board copy belongs to (missing: the own track). */
export const ACTIVE_TRACK_KEY = "driverush:track";
/** Per tab: this visit has started (guest progress from before is gone). */
export const VISIT_KEY = "driverush:visit";
