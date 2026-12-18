/**
 * Where Google sends a learner back after they sign in (`/auth/callback`).
 * The loader checks the trip is the one `/auth/google` started (its signed
 * cookie), swaps the code for Google's ID token and that for a session, then
 * the whole page loads again at the trip's `next`; the wall sends a new
 * account to /welcome first.
 * A refused or broken return shows why, with a way back.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { data, Link, redirectDocument } from "react-router";

import { AuthFrame } from "~/components/account/auth-frame";
import { signInWithGoogleToken } from "~/database/auth/sign-in";
import { nextAfterSignIn } from "~/lib/auth/auth-flow.server";
import {
  exchangeGoogleCode,
  forgetGoogleTrip,
  readGoogleTrip,
} from "~/lib/auth/google.server";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient } from "~/lib/auth/require.server";

import type { Route } from "./+types/auth-callback";

/** The address carries a sign-in code: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

export function meta() {
  return [
    { title: "Signing in | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

const NOT_FINISHED = "Google did not finish signing you in.";

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const code = url.searchParams.get("code");
  const refused = url.searchParams.get("error");
  const trip = await readGoogleTrip(request);
  // One try per trip: the cookie goes whatever happens next.
  await forgetGoogleTrip(headers);
  if (refused) return data({ failure: NOT_FINISHED }, { headers });
  if (!code || !trip || url.searchParams.get("state") !== trip.state)
    return data({ failure: "That sign-in link is not complete." }, { headers });
  const tokens = await exchangeGoogleCode(code, trip, url.origin);
  if (!tokens) return data({ failure: NOT_FINISHED }, { headers });
  const result = await signInWithGoogleToken(supabase, {
    ...tokens,
    nonce: trip.nonce,
  });
  if (result.error !== null)
    return data({ failure: result.error }, { headers });
  throw redirectDocument(await nextAfterSignIn(supabase, trip.next), {
    headers,
  });
}

export default function AuthCallback({ loaderData }: Route.ComponentProps) {
  return (
    <AuthFrame
      title={
        <>
          Sign-in did <em>not finish</em>
        </>
      }
      lede={`${loaderData.failure} Try again, or sign in with your email and password instead.`}
    >
      <Button asChild variant="rush" size="xl">
        <Link to="/sign-in">Back to sign in</Link>
      </Button>
    </AuthFrame>
  );
}
