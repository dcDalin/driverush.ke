/**
 * The service worker's saved pages behind the wall (`public/sw.js`,
 * `PAGES_TO_SAVE`: the learner's home and the game's page) belong to the
 * account signed in:
 *
 *   - `savePrivatePages`: signed in, it saves them ("save-private"). The
 *     worker installs on a visitor's first page, before they have signed
 *     in, and keeps no page that ended at sign-in, so without this a
 *     learner's game page was saved only on a later deploy;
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

export function forgetSavedPages() {
  if (typeof navigator === "undefined") return;
  navigator.serviceWorker?.controller?.postMessage("clear-private");
}
