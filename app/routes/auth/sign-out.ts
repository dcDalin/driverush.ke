/**
 * `/sign-out` (a post): the session ends on the server and in its cookies,
 * then the whole page loads at the home page, so nothing of the account
 * stays on the screen. The browser forgets the phone's saved pages and
 * progress as it signs out (`signOutEverywhere`).
 */
import { redirect, redirectDocument } from "react-router";

import { signOut } from "~/database/auth/sign-in";
import { forgetMe } from "~/lib/auth/me-cookie.server";
import { getRequestClient } from "~/lib/auth/require.server";

import type { Route } from "./+types/sign-out";

export function loader() {
  return redirect("/");
}

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await getRequestClient(request);
  await signOut(supabase);
  forgetMe(headers);
  return redirectDocument("/", { headers });
}
