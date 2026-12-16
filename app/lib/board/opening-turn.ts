/**
 * Whether a drive opens with the turn round the car (`showcase.ts`).
 *
 * Once a visit, on its first drive (owner, 2026-12-16). Before, it played on
 * every try (owner, 2026-11-21) and the stick waited for it, about 7 seconds,
 * a retry after a mistake included. In the 30 days to 16 Dec 2026, PostHog
 * had 99 learners leave 175 drives without ever moving the car. The school
 * is still on the car's paint, its plate, the room and the loader; the turn
 * says it once.
 *
 * A visit is the tab's session (`sessionStorage`), so a reload, or a new
 * build loaded whole (`fresh-build.ts`), does not play it again.
 */

const KEY = "driverush:opening-turn";

let taken = false;

/**
 * True the first time a visit asks: this drive plays the turn. Asking marks
 * it played, so ask once per try, when the try's camera is set up.
 */
export function takeOpeningTurn(): boolean {
  if (taken) return false;
  taken = true;
  try {
    if (window.sessionStorage.getItem(KEY)) return false;
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    // No storage (blocked, or a private window that refuses it): once per
    // page load instead.
  }
  return true;
}

/** Forget the turn was played, as a new visit would. For tests. */
export function forgetOpeningTurn(): void {
  taken = false;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing kept to forget.
  }
}
