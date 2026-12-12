/**
 * Whether the streak sheet is open, shared so the places that show the
 * streak (theory's Today card, the levels page's "Days in a row") open the
 * one sheet the top bar's chip owns, with no context to thread through.
 */
import * as React from "react";

export type StreakSheetSurface = "chip" | "theory_today" | "board_levels";

let open: StreakSheetSurface | null = null;
const listeners = new Set<() => void>();

function set(next: StreakSheetSurface | null) {
  open = next;
  for (const listen of listeners) listen();
}

/** Open the streak sheet, saying where from (for analytics). */
export function openStreakSheet(surface: StreakSheetSurface) {
  set(surface);
}

export function closeStreakSheet() {
  set(null);
}

function subscribe(listen: () => void) {
  listeners.add(listen);
  return () => listeners.delete(listen);
}

/** Where the sheet was opened from, or `null` while it is closed. */
export function useStreakSheetOpen(): StreakSheetSurface | null {
  return React.useSyncExternalStore(
    subscribe,
    () => open,
    () => null,
  );
}
