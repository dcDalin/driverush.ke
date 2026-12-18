/**
 * The server's settings, checked once (gonasi's `getServerEnv`): every
 * module reads them from here, never from `process.env` itself. `initEnv`
 * runs when the server starts (`entry.server.tsx`), so a missing value
 * stops it at once instead of on the first page that needs it.
 */
import {
  type ClientEnv,
  parseServerEnv,
  pickClientEnv,
  type ServerEnv,
} from "./schema";

let cached: ServerEnv | null = null;

/** Checks `process.env` (or `source`), and hands the browser its part. */
export function initEnv(
  source: Record<string, string | undefined> = process.env,
): ServerEnv {
  cached = parseServerEnv(source);
  globalThis.ENV = pickClientEnv(cached);
  return cached;
}

export function getServerEnv(): ServerEnv {
  return cached ?? initEnv();
}

/** The public part, for the page's `window.ENV` (`root.tsx`). */
export function getClientEnv(): ClientEnv {
  return pickClientEnv(getServerEnv());
}

/** Tests that change the settings read them again (never in the app). */
export function forgetServerEnv() {
  cached = null;
}
