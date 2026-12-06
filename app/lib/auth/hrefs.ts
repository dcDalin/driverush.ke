/**
 * The account pages' addresses with `next` (where to go once signed in),
 * for links in the browser and redirects on the server alike.
 */
import { safeNext } from "./safe-next";

function withNext(path: string, next?: string | null) {
  const to = next ? safeNext(next) : "/";
  return to === "/" ? path : `${path}?next=${encodeURIComponent(to)}`;
}

/** Sign in, then `next`. */
export function signInHref(next?: string | null) {
  return withNext("/sign-in", next);
}

/** A new account, then `next` (after /welcome). */
export function signUpHref(next?: string | null) {
  return withNext("/sign-up", next);
}

/** The profile's first questions, then `next`. */
export function welcomeHref(next?: string | null) {
  const to = next ? safeNext(next) : "/";
  return to === "/home" ? "/welcome" : withNext("/welcome", to);
}

/** Staff's second step (an authenticator code), then `next`. */
export function twoStepHref(next?: string | null) {
  return withNext("/sign-in/two-step", next);
}
