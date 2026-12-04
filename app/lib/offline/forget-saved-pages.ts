/**
 * Asks the service worker to forget the pages it saved (`public/sw.js`,
 * "clear-private"): behind the wall they were the signed-out account's own.
 */
export function forgetSavedPages() {
  if (typeof navigator === "undefined") return;
  navigator.serviceWorker?.controller?.postMessage("clear-private");
}
