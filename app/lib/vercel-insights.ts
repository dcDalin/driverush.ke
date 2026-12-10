/**
 * Vercel's Web Analytics and Speed Insights (owner, 2026-12-10), mounted once
 * in the root (`components/analytics/vercel-insights.tsx`). Both are served
 * from this site (`/_vercel/...`, no CSP change) and set no cookie. PostHog
 * stays the product analytics (`docs/analytics.md`); these two are Vercel's
 * page counts and real phones' Core Web Vitals.
 *
 *  - Production only (`APP_ENV`), never on `/tools`, `/school` or `/console`.
 *  - No query string ever leaves: `?invite=`, `?next=` and the like are
 *    stripped in `beforeSend`.
 *  - Speed Insights reports a sample of visits (`SPEED_SAMPLE`), to stay
 *    inside its free events; Web Analytics counts every page view.
 */
const NEVER = /^\/(tools|school|console)(\/|$)/;

/** The share of visits Speed Insights reports. */
export const SPEED_SAMPLE = 0.3;

export function insightsAllowedHere(pathname: string, appEnv: string): boolean {
  return appEnv === "production" && !NEVER.test(pathname);
}

/**
 * The address an event may carry: no query string or hash, and none at all
 * (the event is dropped) for a page that is never measured.
 */
export function cleanEventUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url, "https://driverush.ke");
  } catch {
    return null;
  }
  if (NEVER.test(parsed.pathname)) return null;
  return `${parsed.origin}${parsed.pathname}`;
}

/** Each package's `beforeSend`: the same event with a clean address. */
export function cleanEvent<T extends { url: string }>(event: T): T | null {
  const url = cleanEventUrl(event.url);
  return url ? { ...event, url } : null;
}
