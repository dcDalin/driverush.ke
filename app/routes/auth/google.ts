/**
 * `/auth/google`: "Continue with Google" posts here. The server starts the
 * round trip (`googleSignInUrl`, PKCE; the verifier rides in a cookie) and
 * sends the browser to Google, which comes back to `/auth/callback?next=`.
 */
import { redirect } from "react-router";

import { googleSignInUrl } from "~/database/auth/sign-in";
import { getRequestClient } from "~/lib/auth/require.server";
import { safeNext } from "~/lib/auth/safe-next";
import { callbackUrl, googleEnabled } from "~/lib/auth/sign-in";
import { redirectWithError } from "~/lib/forms/toast.server";

import type { Route } from "./+types/google";

export function loader() {
  return redirect("/sign-in");
}

export async function action({ request, url }: Route.ActionArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const form = await request.formData();
  const next = safeNext(String(form.get("next") ?? "/"));
  if (!googleEnabled())
    return redirectWithError(
      "/sign-in",
      "Google sign-in is not available yet.",
      { headers },
    );
  const result = await googleSignInUrl(supabase, callbackUrl(url.origin, next));
  if (result.error !== null)
    return redirectWithError("/sign-in", result.error, { headers });
  return redirect(result.data, { headers });
}
