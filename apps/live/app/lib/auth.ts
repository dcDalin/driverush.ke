/**
 * The live app's wall (docs/live/architecture.md, "Signing in once for both
 * sites"): everything is for signed-in people with a finished profile. The
 * session is driverush.ke's (shared cookies); anyone else goes to the main
 * site's `/auth/live`, which signs them in (and finishes their profile) and
 * sends them back to the page they asked for.
 */
import { liveSignInUrl } from "@workspace/session";
import { redirect } from "react-router";

import { getMe, type Me } from "~/database/profile";
import { getSupabase } from "~/database/supabase";
import { type ClientEnv, loadClientEnv } from "~/lib/env";

export type SignedIn = { me: Me; env: ClientEnv };

/** The path and query of an address, which the main site sends back to. */
export function pathOf(url: URL) {
  return `${url.pathname}${url.search}`;
}

/** The signed-in person, or a redirect to sign in on driverush.ke. */
export async function requireSignedIn(request: Request): Promise<SignedIn> {
  const env = await loadClientEnv();
  const me = await getMe(getSupabase(env));
  if (!me || !me.onboarded) {
    throw redirect(
      liveSignInUrl(env.MAIN_ORIGIN, pathOf(new URL(request.url))),
    );
  }
  return { me, env };
}
