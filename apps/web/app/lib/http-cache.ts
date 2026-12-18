/**
 * Cache-Control values, in one place. Public pages are the same for every
 * visitor (the session is read in the browser), so Netlify's CDN may keep
 * them; pages about one person never are.
 */

/** A server-rendered public page: the CDN keeps it an hour, then serves it stale while it renders the next. */
export const PUBLIC_PAGE_CACHE =
  "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";

/** Public, but drawn from data that changes (schools' own pages): five minutes. */
export const PUBLIC_DATA_PAGE_CACHE =
  "public, max-age=0, s-maxage=300, stale-while-revalidate=86400";

/** Anything about one signed-in person. */
export const PRIVATE_NO_STORE = "private, no-store";

/**
 * Netlify's own header for its CDN. Each edge node keeps its own copy, and
 * Kenya is served by a cluster of them in Frankfurt, so most visits missed
 * and went to the function in Ohio. `durable` adds Netlify's shared cache
 * behind the nodes: one render serves every node until it expires.
 */
export const NETLIFY_CDN_CACHE = "Netlify-CDN-Cache-Control";

/**
 * The Netlify CDN value for an answer's Cache-Control: the same rules plus
 * `durable` when a shared cache may keep it (unchanged if it already says
 * so), otherwise null (private, or no `s-maxage`).
 */
export function netlifyCdnCacheFor(cacheControl: string | null): string | null {
  if (!cacheControl) return null;
  const directives = cacheControl
    .split(",")
    .map((part) => part.trim().toLowerCase());
  const shared =
    directives.includes("public") &&
    directives.some((part) => part.startsWith("s-maxage=")) &&
    !directives.some((part) =>
      ["private", "no-store", "no-cache"].includes(part),
    );
  if (!shared) return null;
  return directives.includes("durable")
    ? cacheControl
    : `${cacheControl}, durable`;
}
