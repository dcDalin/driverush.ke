/**
 * Whether this page has compared the phone's progress with the account's
 * yet (`sync.ts`'s first sync). Anything that decides once from progress
 * (the session's offer card) waits for it when signed in, or it could
 * decide on a fresh phone's empty board a moment before the account's copy
 * comes down. Kept apart from `sync.ts` so reading it loads nothing.
 */
import * as React from "react";

let synced: string | null = null;
const listeners = new Set<() => void>();

/** The first sync for `userId` is done on this page (and no reload follows). */
export function markFirstSync(userId: string) {
  synced = userId;
  // Also on the page, for the end-to-end tests: nothing reloads after this.
  const root =
    typeof document === "undefined" ? undefined : document.documentElement;
  if (root?.dataset) root.dataset.synced = "";
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** Whether `userId`'s progress on this phone is the account's by now. */
export function useFirstSyncDone(userId: string | null): boolean {
  const who = React.useSyncExternalStore(
    subscribe,
    () => synced,
    () => null,
  );
  return userId !== null && who === userId;
}
