/**
 * The site links in emails and Paystack's return address point at. Never
 * the request's own Host (a request can say any host it likes): in
 * production it is `APP_ORIGIN`, else Vercel's own name for the deployment,
 * else driverush.ke. Only while developing does it follow the request, so a
 * local stack's links open the local app (the pen test, 2026-11-28).
 */
const SITE = "https://driverush.ke";

export function appOrigin(
  request: Request,
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.APP_ORIGIN) {
    try {
      return new URL(env.APP_ORIGIN).origin;
    } catch {
      // a broken setting falls through to the safe answers below
    }
  }
  if (env.NODE_ENV === "production") {
    if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) {
      return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
    }
    if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
    return SITE;
  }
  return new URL(request.url).origin;
}
