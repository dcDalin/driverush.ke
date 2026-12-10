/**
 * The service worker's saved pages behind the wall (`public/sw.js`,
 * `PAGES_TO_SAVE`: the learner's home and the game's page) belong to the
 * account signed in:
 *
 *   - `savePrivatePages`: signed in, it saves them and the board's files
 *     ("save-private"), and saves the board again after a deploy changed
 *     it. The worker installs on a visitor's first page with only a few
 *     small files (owner, 2026-12-10: no board for visitors, crawlers or
 *     Vercel's deploy screenshots), and keeps no page that ended at sign-in;
 *   - `forgetSavedPages`: signed out, it forgets them ("clear-private"):
 *     they were the signed-out account's own.
 */
export function savePrivatePages() {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) return;
  // The worker may still be installing on a first visit: wait for it.
  void navigator.serviceWorker.ready
    .then((registration) => registration.active?.postMessage("save-private"))
    .catch(() => {
      // No worker only means no offline copy.
    });
}

/**
 * The build whose theory course the worker saved (`theory-offline.ts`). Kept
 * here, with the pages it goes with: the course's routes are among the saved
 * pages, so forgetting them forgets this too, and the course is saved again
 * on its next open.
 */
export const THEORY_SAVED_KEY = "driverush:theory-saved";

export function forgetSavedPages() {
  if (typeof navigator === "undefined") return;
  navigator.serviceWorker?.controller?.postMessage("clear-private");
  try {
    localStorage.removeItem(THEORY_SAVED_KEY);
  } catch {
    // Storage blocked: nothing was kept.
  }
}
