/**
 * What the account pages share on the server (owner, 2026-12-04): where a
 * person goes once signed in, the address a new account or a reset is
 * waiting on (a signed, short-lived cookie: never in the URL), and sending
 * someone who is already signed in on their way.
 */
import { createCookie, redirect } from "react-router";

import { holdsStaffRole } from "~/database/auth/held-role";
import { twoStepState } from "~/database/auth/two-step";
import { getMyProfile } from "~/database/profiles/profile";
import type { TypedSupabaseClient } from "~/database/types";
import { getServerEnv } from "~/lib/env/env.server";

import { twoStepHref, welcomeHref } from "./hrefs";
import { getRequestClient } from "./require.server";
import { safeNext } from "./safe-next";

/** The page after signing in: `next`, else the learner's home. */
export function afterSignIn(next: string | null | undefined) {
  const to = safeNext(next);
  return to === "/" ? "/home" : to;
}

/**
 * Where someone goes the moment they are signed in: /welcome first when
 * their profile waits (a new account, owner 2026-12-04), even when `next`
 * is a public page the wall would never stop them on; otherwise `next`.
 */
export async function nextAfterSignIn(
  supabase: TypedSupabaseClient,
  next: string | null | undefined,
) {
  const to = afterSignIn(next);
  const profile = await getMyProfile(supabase).catch(() => null);
  // DriveRush staff give their authenticator code first (owner, 2026-12-06:
  // two-step sign-in), or their role does not count.
  if (profile && (await needsTwoStep(supabase, profile.id)))
    return twoStepHref(to);
  return profile && !profile.onboarded ? welcomeHref(to) : to;
}

async function needsTwoStep(supabase: TypedSupabaseClient, userId: string) {
  if (!(await holdsStaffRole(supabase, userId).catch(() => false)))
    return false;
  const state = await twoStepState(supabase).catch(() => "done" as const);
  return state === "verify" || state === "enrol";
}

/**
 * The email a code was sent to, between the form that sent it and the page
 * that takes the code (an hour, as long as the code lasts).
 */
const pendingEmail = createCookie("dr_pending_email", {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  maxAge: 60 * 60,
  secure: process.env.NODE_ENV === "production",
  secrets: [getServerEnv().SESSION_SECRET],
});

export async function setPendingEmail(headers: Headers, email: string) {
  headers.append("Set-Cookie", await pendingEmail.serialize(email));
}

export async function readPendingEmail(request: Request) {
  const value: unknown = await pendingEmail.parse(
    request.headers.get("Cookie"),
  );
  return typeof value === "string" && value.includes("@") ? value : null;
}

export async function clearPendingEmail(headers: Headers) {
  headers.append(
    "Set-Cookie",
    await pendingEmail.serialize("", { maxAge: 0, expires: new Date(0) }),
  );
}

/**
 * An account page's loader: someone already signed in goes on to `next`
 * (the wall sends them to /welcome if their profile waits). Returns the
 * request's client otherwise.
 */
export async function sendSignedInOn(request: Request, url: URL) {
  const context = await getRequestClient(request);
  if (context.caller.signedIn) {
    throw redirect(afterSignIn(url.searchParams.get("next")), {
      headers: context.headers,
    });
  }
  return context;
}
