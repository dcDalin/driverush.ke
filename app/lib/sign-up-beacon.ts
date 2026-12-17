/**
 * Counts a finished sign-up once, in analytics. `/welcome` posts through a
 * fetcher and its action answers success with a full-page redirect, so the
 * form never learns it worked: a submit can still be refused (a username
 * taken meanwhile). The action sets this short cookie only on success, and
 * the next page, whichever it is, reads it, sends `sign_up` and clears it.
 *
 * Readable by the page (not HttpOnly): it carries nothing but how the
 * account signs in.
 */
import * as React from "react";

import { analytics } from "./analytics";

export const SIGNED_UP_COOKIE = "dr_signed_up";

export type SignUpMethod = "google" | "email";

/** Long enough for the redirect after /welcome, and no longer. */
const MAX_AGE = 600;

/** The Set-Cookie the welcome action adds on success. */
export function signedUpCookie(method: SignUpMethod, secure: boolean): string {
  return `${SIGNED_UP_COOKIE}=${method}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** How the account signs in, from the token's providers. */
export function signUpMethodOf(
  providers: readonly string[] | undefined,
): SignUpMethod {
  return providers?.includes("google") ? "google" : "email";
}

/** The method in a `document.cookie` string, if the cookie is there. */
export function signedUpFrom(cookies: string): SignUpMethod | null {
  const hit = cookies
    .split(/;\s*/)
    .find((part) => part.startsWith(`${SIGNED_UP_COOKIE}=`));
  const value = hit?.slice(SIGNED_UP_COOKIE.length + 1);
  return value === "google" || value === "email" ? value : null;
}

/** In the root: sends the sign-up the welcome action marked, once. */
export function useSignUpBeacon() {
  React.useEffect(() => {
    try {
      const method = signedUpFrom(document.cookie);
      if (!method) return;
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${SIGNED_UP_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
      analytics.signUpCompleted({ method });
    } catch {
      // Measuring never breaks a page.
    }
  }, []);
}
