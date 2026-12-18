/**
 * One sign-in for driverush.ke and live.driverush.ke (docs/live/architecture.md,
 * "Signing in once for both sites"). Both apps keep the Supabase session in
 * the same cookies: in production they are set for `.driverush.ke`, so the
 * live app reads what the main site wrote; locally both sites are on
 * `localhost` (cookies ignore the port), so no domain is set.
 *
 * Pure TypeScript, no Supabase import: the main app hands these options to
 * `@supabase/ssr` on its server and in the browser, the live app to its
 * browser client.
 */

export type AppEnv = "development" | "test" | "production";

/** The domain the session cookies are set for in production. */
export const SESSION_COOKIE_DOMAIN = ".driverush.ke";

/** driverush.ke, where people sign in. */
export const MAIN_ORIGINS: Record<AppEnv, string> = {
  production: "https://driverush.ke",
  development: "http://localhost:5730",
  test: "http://localhost:5730",
};

/** live.driverush.ke, the live classes app (`apps/live`). */
export const LIVE_ORIGINS: Record<AppEnv, string> = {
  production: "https://live.driverush.ke",
  development: "http://localhost:5770",
  test: "http://localhost:5770",
};

/** `@supabase/ssr`'s cookie options for the session, the same in both apps. */
export type SessionCookieOptions = {
  path: "/";
  sameSite: "lax";
  secure: boolean;
  domain?: string;
};

export function sessionCookieOptions(appEnv: AppEnv): SessionCookieOptions {
  return appEnv === "production"
    ? {
        path: "/",
        sameSite: "lax",
        secure: true,
        domain: SESSION_COOKIE_DOMAIN,
      }
    : { path: "/", sameSite: "lax", secure: false };
}

/**
 * A path on the live app, or `/` (its classes) for anything that is not a
 * plain path on it: another host, `//`, a backslash or a control character,
 * raw or %-encoded, all go to `/`.
 */
export function safeLivePath(raw: string | null | undefined): string {
  if (!raw || raw.length > 2048) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return "/";
  }
  for (const text of [raw, decoded]) {
    // eslint-disable-next-line no-control-regex
    if (/[\\\u0000-\u001f\u007f]/.test(text) || text.startsWith("//")) {
      return "/";
    }
  }
  const base = "https://live.invalid";
  const url = new URL(raw, base);
  if (url.origin !== base) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Where the main site sends someone signed in: the live app's `to`. */
export function liveUrl(appEnv: AppEnv, to: string | null | undefined) {
  return `${LIVE_ORIGINS[appEnv]}${safeLivePath(to)}`;
}

/**
 * The live app's way in for someone not signed in: the main site's
 * `/auth/live`, which signs them in (and through `/welcome` or the staff
 * code when those wait) and sends them back to `to` on the live app.
 */
export function liveSignInUrl(mainOrigin: string, to: string) {
  return `${mainOrigin}/auth/live?to=${encodeURIComponent(safeLivePath(to))}`;
}

// The move to `.driverush.ke` (docs/live/operations.md, "The cookie change").

/** Supabase's own cookies: the session (in chunks) and Google's verifier. */
export function isSessionCookie(name: string) {
  return name.startsWith("sb-");
}

/** Set once a browser's session cookies were moved to `.driverush.ke`. */
export const MOVED_MARKER = "dr_session_domain";

/** How long Supabase keeps its cookies (its default, 400 days). */
export const SESSION_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

export type RequestCookie = { name: string; value: string };
export type CookieToSet = {
  name: string;
  value: string;
  options: {
    path: "/";
    maxAge: number;
    sameSite?: "lax";
    secure?: boolean;
    domain?: string;
  };
};

/**
 * Moves a browser's session cookies to `.driverush.ke`, in production only.
 *
 * Until a browser has the marker, its session cookies were set for
 * driverush.ke alone. Each is set again for `.driverush.ke` with the same
 * value and the old one is deleted (a cookie without `Domain` is the old,
 * host-only one), so nobody is signed out. A name sent twice means both
 * exist (a tab still on the old code refreshed its session after the move):
 * the last one sent is the newer, so it wins and is moved the same way.
 *
 * Answers the cookies to read for this request (one per name) and the
 * cookies to set on the response.
 */
export function moveSessionCookies(
  cookies: readonly RequestCookie[],
  appEnv: AppEnv,
): { cookies: RequestCookie[]; set: CookieToSet[] } {
  const latest = new Map<string, string>();
  const seen = new Set<string>();
  let duplicate = false;
  for (const { name, value } of cookies) {
    if (isSessionCookie(name)) {
      if (seen.has(name)) duplicate = true;
      seen.add(name);
    }
    latest.set(name, value);
  }
  const read = [...latest].map(([name, value]) => ({ name, value }));
  if (appEnv !== "production") return { cookies: read, set: [] };

  const session = read.filter(({ name }) => isSessionCookie(name));
  if (session.length === 0) return { cookies: read, set: [] };
  if (latest.has(MOVED_MARKER) && !duplicate) return { cookies: read, set: [] };

  const domain = sessionCookieOptions("production");
  const set: CookieToSet[] = [];
  for (const { name, value } of session) {
    set.push({ name, value: "", options: { path: "/", maxAge: 0 } });
    set.push({
      name,
      value,
      options: { ...domain, maxAge: SESSION_COOKIE_MAX_AGE },
    });
  }
  set.push({
    name: MOVED_MARKER,
    value: "1",
    options: { ...domain, maxAge: SESSION_COOKIE_MAX_AGE },
  });
  return { cookies: read, set };
}
