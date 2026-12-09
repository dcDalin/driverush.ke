/**
 * A lazily loaded piece of the app (`import()`), asked for again when the
 * download fails: a phone on a weak line drops the odd file, and one
 * dropped file shouldn't cost the learner the board or a lesson's scene.
 * Browsers no longer keep a failed module fetch, so asking again fetches
 * it afresh. A file that is gone for good (an older build's, after a
 * deploy) still fails after the last try; the page's error handling
 * reloads onto the new build (`fresh-build.ts`).
 */
export async function importWithRetry<T>(
  load: () => Promise<T>,
  {
    tries = 3,
    wait = 800,
    sleep = (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: {
    /** How many times in all. */
    tries?: number;
    /** The first wait in ms; each one after doubles. */
    wait?: number;
    /** For tests. */
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await load();
    } catch (error) {
      last = error;
      // Offline: no point asking now. The caller shows what it has.
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        break;
      }
      if (i < tries - 1) await sleep(wait * 2 ** i);
    }
  }
  throw last;
}
