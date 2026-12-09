/**
 * The sign-in wall (owner, 2026-12-04: accounts are required). Every
 * product page, the board and the trainers, theory, the leaderboards, a
 * learner's own pages, the school dashboard and the console, sits under
 * the `signed-in` layout (`routes/layouts/signed-in.tsx`), whose middleware
 * asks this once per request, documents and data requests alike:
 *
 *   signed out      a redirect to `/sign-in?next=<this page>`
 *   not onboarded   a redirect to `/welcome?next=<this page>` (a name, a
 *                   username and public or private come first)
 *   otherwise       the person and their profile, for the page's loaders
 *                   (`signedInOf`) and the layout's own data
 *
 * Marketing and SEO pages stay public and are never under it. The answer is
 * never kept by a cache, and it carries the cookies Supabase refreshed
 * (`privatePage`). The database checks every call again: this only decides
 * which page someone gets.
 */
import {
  createContext,
  type MiddlewareFunction,
  redirect,
  type RouterContextProvider,
} from "react-router";

import { signOut } from "~/database/auth/sign-in";
import { getMyProfile, type MyProfile } from "~/database/profiles/profile";
import { keepProfile, keptProfile } from "~/lib/auth/me-cookie.server";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient, type SignedIn } from "~/lib/auth/require.server";
import { timed } from "~/lib/server/server-timing.server";

import { signInHref, welcomeHref } from "./hrefs";
import { safeNext } from "./safe-next";

export type SignedInContext = SignedIn & { profile: MyProfile };

const signedInContext = createContext<SignedInContext | null>(null);

/**
 * The page someone asked for, as a `next`: the clean address, without the
 * `.data` (taken off by the caller) or the router's own `_routes` (a data
 * request names the routes it wants), so sign-in returns to the page itself.
 */
export function nextFrom(url: URL) {
  const search = new URLSearchParams(url.search);
  search.delete("_routes");
  const query = search.toString();
  return safeNext(`${url.pathname}${query ? `?${query}` : ""}`);
}

/**
 * Who is asking and their profile, or the redirect that sends them where
 * they must go first. `onboarding: false` lets someone not yet onboarded
 * through (only `/welcome` itself).
 */
export async function readSignedIn(
  request: Request,
  url: URL,
  { onboarding = true }: { onboarding?: boolean } = {},
): Promise<SignedInContext> {
  const context = await getRequestClient(request);
  if (!context.caller.signedIn) {
    throw redirect(signInHref(nextFrom(url)), { headers: context.headers });
  }
  // Kept from a request a few minutes ago (`me-cookie.server.ts`), or read.
  let profile = keptProfile(request, context.caller.userId);
  if (!profile) {
    profile = await getMyProfile(context.supabase);
    if (profile) keepProfile(context.headers, profile);
  }
  if (!profile) {
    // An account the database has no profile for (deleted, or a local
    // reseed): start again. Its token still checks out (`getClaims` reads
    // the signature, not the account), so `/sign-in` would take it for
    // signed in and send it straight back here, round and round. Ended on
    // this device first, its cookies cleared with the redirect.
    await signOut(context.supabase);
    throw redirect(signInHref(nextFrom(url)), { headers: context.headers });
  }
  if (onboarding && !profile.onboarded) {
    throw redirect(welcomeHref(nextFrom(url)), { headers: context.headers });
  }
  return { ...(context as SignedIn), profile };
}

/** The `signed-in` layout's middleware: the wall, once per request. */
export const signedInMiddleware: MiddlewareFunction<Response> = async (
  args,
  next,
) => {
  const { request, context } = args;
  const url = new URL(request.url);
  // A data request's address ends in `.data`; the page is the one before.
  url.pathname = url.pathname.replace(/\.data$/, "").replace(/\/_root$/, "/");
  context.set(
    signedInContext,
    await timed(request, "gate", () => readSignedIn(request, url)),
  );
  return privatePage(args, next);
};

/** The person behind the wall, for a loader or action under it. */
export function signedInOf(
  context: Readonly<RouterContextProvider>,
): SignedInContext {
  const signedIn = context.get(signedInContext);
  if (!signedIn) throw new Error("signedInOf: not under the signed-in layout");
  return signedIn;
}
