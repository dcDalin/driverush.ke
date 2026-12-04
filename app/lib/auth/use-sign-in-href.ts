/**
 * "Sign in" links that come back to this page once signed in.
 */
import { useLocation } from "react-router";

import { signInHref, signUpHref } from "./hrefs";

export function useSignInHref() {
  const { pathname, search } = useLocation();
  return signInHref(`${pathname}${search}`);
}

export function useSignUpHref() {
  const { pathname, search } = useLocation();
  return signUpHref(`${pathname}${search}`);
}
