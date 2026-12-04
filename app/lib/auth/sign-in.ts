/**
 * What the account pages share in the browser and on the server: the code's
 * length, the password rule's words, Google's switch and where its round
 * trip comes back to. The calls themselves run in the pages' server actions
 * (`~/database/auth/sign-in`, owner 2026-12-04).
 */
import { safeNext } from "./safe-next";

export const CODE_LENGTH = 6;

export const PASSWORD_RULE = "At least 8 characters, with letters and numbers.";

export { EMAIL_NOT_CONFIRMED } from "~/database/auth/sign-in";

/** Where the Google round trip comes back to, then carries on to `next`. */
export function callbackUrl(origin: string, next: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(safeNext(next))}`;
}

/** Google shows only when this build turns it on (the provider needs keys). */
export function googleEnabled(
  env: Record<string, string | undefined> = import.meta.env,
) {
  return env.VITE_AUTH_GOOGLE === "on";
}
