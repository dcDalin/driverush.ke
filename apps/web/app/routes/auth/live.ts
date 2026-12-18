/**
 * `/auth/live?to=` (docs/live/architecture.md, "Signing in once for both
 * sites"): the way in to live.driverush.ke. Someone signed in goes straight
 * to `to` on the live app; anyone else signs in here first (and on through
 * `/welcome` or the staff code when those wait, `nextAfterSignIn`) and
 * comes back to this address, which sends them on. The live app's session
 * is this site's: the cookies are set for `.driverush.ke`
 * (`@workspace/session`). `to` is only ever a path on the live app.
 */
import { liveUrl, safeLivePath } from "@workspace/session";
import { redirect } from "react-router";

import { nextAfterSignIn } from "~/lib/auth/auth-flow.server";
import { signInHref } from "~/lib/auth/hrefs";
import { getRequestClient } from "~/lib/auth/require.server";
import { getServerEnv } from "~/lib/env/env.server";

import type { Route } from "./+types/live";

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const to = safeLivePath(url.searchParams.get("to"));
  const self = `/auth/live?to=${encodeURIComponent(to)}`;
  if (!caller.signedIn) throw redirect(signInHref(self), { headers });
  const next = await nextAfterSignIn(supabase, self);
  if (next !== self) throw redirect(next, { headers });
  throw redirect(liveUrl(getServerEnv().APP_ENV, to), { headers });
}
