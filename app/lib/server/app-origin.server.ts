/**
 * The site links in emails and Paystack's return address point at:
 * `APP_ORIGIN`, in every environment. Never the request's own Host (a
 * request can say any host it likes; the pen test, 2026-11-28).
 */
import { getServerEnv } from "~/lib/env/env.server";

export function appOrigin(): string {
  return getServerEnv().APP_ORIGIN;
}
