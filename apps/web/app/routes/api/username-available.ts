/**
 * Whether a username is free, asked as the person types it (onboarding and
 * settings): `{ answer: "ok" | "taken" | "invalid" | "reserved" }`. Signed
 * in only; says nothing about who has a name.
 */
import { data } from "react-router";

import { usernameAvailable } from "~/database/profiles/profile";
import { requireUser } from "~/lib/auth/require.server";
import { normalizeUsername, usernameProblem } from "~/lib/profile/username";

import type { Route } from "./+types/username-available";

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await requireUser(request);
  const name = normalizeUsername(url.searchParams.get("u") ?? "");
  if (usernameProblem(name))
    return data({ name, answer: "invalid" as const }, { headers });
  const answer = await usernameAvailable(supabase, name);
  return data({ name, answer }, { headers });
}
