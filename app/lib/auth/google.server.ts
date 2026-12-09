/**
 * Google's round trip, run by the site itself (owner, 2026-12-09): the
 * browser goes from `/auth/google` to Google and comes back to
 * `/auth/callback` on our own address, so Google's page reads "to continue
 * to driverush.ke", never the Supabase project's address. The server swaps
 * Google's code for an ID token and hands that to Supabase Auth
 * (`signInWithGoogleToken`), which makes the session as before.
 *
 * What the trip must remember (the state, the nonce, the PKCE verifier and
 * `next`) rides in a signed, httpOnly cookie for ten minutes, never the URL.
 */
import { createHash, randomBytes } from "node:crypto";

import { createCookie } from "react-router";
import { z } from "zod";

import { getServerEnv } from "~/lib/env/env.server";

import { safeNext } from "./safe-next";

export const GOOGLE_AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";

/** Where Google sends the browser back to: one fixed address per origin. */
export function googleRedirectUri(origin: string): string {
  return `${origin}/auth/callback`;
}

const tripSchema = z.object({
  state: z.string().min(20),
  nonce: z.string().min(20),
  verifier: z.string().min(40),
  next: z.string(),
});

export type GoogleTrip = z.infer<typeof tripSchema>;

const tripCookie = createCookie("dr_google", {
  httpOnly: true,
  // Lax: Google's way back is a top-level GET from another site.
  sameSite: "lax",
  path: "/auth",
  maxAge: 10 * 60,
  secure: process.env.NODE_ENV === "production",
  secrets: [getServerEnv().SESSION_SECRET],
});

const random = (bytes: number) => randomBytes(bytes).toString("base64url");

const sha256 = (value: string) => createHash("sha256").update(value);

/** A new trip: unguessable values, and the page to land on afterwards. */
export function newGoogleTrip(next: string): GoogleTrip {
  return {
    state: random(24),
    nonce: random(24),
    verifier: random(48),
    next: safeNext(next),
  };
}

/** Google's sign-in page for this trip. */
export function googleAuthorizeUrl(trip: GoogleTrip, origin: string): string {
  const url = new URL(GOOGLE_AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: getServerEnv().GOOGLE_OAUTH_CLIENT_ID,
    redirect_uri: googleRedirectUri(origin),
    response_type: "code",
    scope: "openid email profile",
    state: trip.state,
    // Supabase Auth compares the ID token's nonce with the SHA-256 (hex) of
    // the one it is handed.
    nonce: sha256(trip.nonce).digest("hex"),
    code_challenge: sha256(trip.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

export async function keepGoogleTrip(headers: Headers, trip: GoogleTrip) {
  headers.append("Set-Cookie", await tripCookie.serialize(trip));
}

/** The trip the browser left on, or null (none, tampered with, too old). */
export async function readGoogleTrip(
  request: Request,
): Promise<GoogleTrip | null> {
  const value: unknown = await tripCookie.parse(request.headers.get("Cookie"));
  const trip = tripSchema.safeParse(value);
  return trip.success ? trip.data : null;
}

export async function forgetGoogleTrip(headers: Headers) {
  headers.append("Set-Cookie", await tripCookie.serialize("", { maxAge: 0 }));
}

const tokensSchema = z.object({
  id_token: z.string().min(1),
  access_token: z.string().min(1).optional(),
});

/**
 * Swaps Google's code for the person's ID token (and access token), with
 * the client's secret and the trip's verifier. Null when Google refuses.
 */
export async function exchangeGoogleCode(
  code: string,
  trip: GoogleTrip,
  origin: string,
): Promise<{ idToken: string; accessToken?: string } | null> {
  const env = getServerEnv();
  try {
    const response = await fetch(GOOGLE_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: env.GOOGLE_OAUTH_CLIENT_ID,
        client_secret: env.GOOGLE_OAUTH_SECRET,
        redirect_uri: googleRedirectUri(origin),
        code_verifier: trip.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const tokens = tokensSchema.safeParse(await response.json());
    if (!tokens.success) return null;
    return {
      idToken: tokens.data.id_token,
      accessToken: tokens.data.access_token,
    };
  } catch {
    return null;
  }
}
