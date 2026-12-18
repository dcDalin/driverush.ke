/**
 * Who is signed in (`my_profile()`, the main app's `getMyProfile`). The live
 * app reads only what it shows: the name, the username and whether the
 * profile is finished (`/welcome` on the main site).
 */
import { z } from "zod";

import type { LiveSupabase } from "./supabase";

const row = z.object({
  id: z.string(),
  full_name: z.string().nullable(),
  username: z.string().nullable(),
  avatar_url: z.string().nullable(),
  onboarded_at: z.string().nullable(),
});

export type Me = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  onboarded: boolean;
};

/** The signed-in person, or null when nobody is (or they have no profile). */
export async function getMe(supabase: LiveSupabase): Promise<Me | null> {
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) return null;
  const { data, error } = await supabase.rpc("my_profile");
  if (error) throw new Error(`my_profile: ${error.message}`);
  const first = z.array(row).parse(data)[0];
  if (!first) return null;
  return {
    id: first.id,
    name: first.full_name?.trim() || first.username || "You",
    username: first.username,
    avatarUrl: first.avatar_url,
    onboarded: first.onboarded_at !== null,
  };
}

/** Signs out of both sites (the cookies are shared). */
export async function signOut(supabase: LiveSupabase) {
  await supabase.auth.signOut();
}
