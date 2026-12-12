/**
 * Database reads while the build prerenders the public pages (owner,
 * 2026-12-10). React Router gives each prerendered page 10 seconds and
 * never retries (8.5 lets us set neither, only the concurrency), and the
 * first page also pays for loading the server bundle. The root loader reads
 * the live database (the board's schools, the promotions, the pass prices),
 * so a database slow at that moment, as while Supabase applies the same
 * push's migrations, failed a deploy (df7e1067). So at build a read gets
 * `BUILD_READ_TIMEOUT_MS`, then its fallback (no schools, no promotions, no
 * prices) for the rest of the build, and the page marks its lists old so
 * the browser asks for them at once (`useFreshList`, `usePassOffer`).
 * Before the first page, `prerenderWarmUp` (`vite.config.ts`) loads the
 * app and does these reads once, outside React Router's 10 seconds.
 */

/** The longest one database read may take while the build prerenders. */
export const BUILD_READ_TIMEOUT_MS = 3_000;

/**
 * Inside the build's prerender: React Router sets `IS_RR_BUILD_REQUEST`
 * while it renders the pages (a fact of the build, not a setting).
 */
export function prerendering(): boolean {
  return process.env.IS_RR_BUILD_REQUEST === "yes";
}

/** A read's time limit: its own, or the build's shorter one. */
export function readTimeoutMs(normalMs: number): number {
  return prerendering() ? Math.min(normalMs, BUILD_READ_TIMEOUT_MS) : normalMs;
}

/**
 * When the root loader's lists were read, for the browser's refresh
 * (`useFreshList`): now, or 0 when either is the empty fallback of a slow
 * database, so the browser asks for them at once instead of trusting them
 * for ten minutes.
 */
export function listsReadAt(ok: boolean, now: number): number {
  return ok ? now : 0;
}
