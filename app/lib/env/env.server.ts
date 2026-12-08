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
  if (
    cached.APP_ENV === "production" &&
    cached.PAYSTACK_SECRET_KEY.startsWith("sk_test_")
  )
    console.warn(
      "Paystack is in test mode: no real money moves until PAYSTACK_SECRET_KEY is the sk_live_ key.",
    );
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
