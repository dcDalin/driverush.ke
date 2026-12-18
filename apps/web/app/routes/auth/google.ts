/**
 * `/auth/google`: "Continue with Google" posts here. The server starts the
 * round trip itself (`lib/auth/google.server.ts`: state, nonce and PKCE in
 * a signed cookie) and sends the browser to Google, which comes back to
 * `/auth/callback` on our own address (owner, 2026-12-09: Google's page
 * says "to continue to driverush.ke").
 */
import { redirect } from "react-router";

import {
  googleAuthorizeUrl,
  keepGoogleTrip,
  newGoogleTrip,
} from "~/lib/auth/google.server";
import { getRequestClient } from "~/lib/auth/require.server";

import type { Route } from "./+types/google";

export function loader() {
  return redirect("/sign-in");
}

export async function action({ request, url }: Route.ActionArgs) {
  const { headers } = await getRequestClient(request);
  const form = await request.formData();
  const trip = newGoogleTrip(String(form.get("next") ?? "/"));
  await keepGoogleTrip(headers, trip);
  return redirect(googleAuthorizeUrl(trip, url.origin), { headers });
}
