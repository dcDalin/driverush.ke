/**
 * A person's profile (owner, 2026-12-04): accounts are required, and right
 * after sign-up each person picks a name, a username and public or private
 * (`complete_onboarding`, once); settings change them (`update_my_profile`).
 * Other learners see them at `/<username>` (`profile_by_username`): in full
 * when public, a lock and a masked username when private, except to their
 * own schools and DriveRush staff. No client writes the table directly.
 * The guide: docs/accounts.md.
 */
import { orThrow, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

export type MyProfile = {
  id: string;
  email: string | null;
  fullName: string | null;
  username: string | null;
  isPrivate: boolean;
  avatarUrl: string | null;
  onboarded: boolean;
  createdAt: string;
};

/** The signed-in person's own profile, or null when they have none. */
export async function getMyProfile(
  supabase: TypedSupabaseClient,
): Promise<MyProfile | null> {
  const rows = orThrow(await supabase.rpc("my_profile"));
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: (row.email as string | null) ?? null,
    fullName: (row.full_name as string | null) ?? null,
    username: (row.username as string | null) ?? null,
    isPrivate: row.is_private,
    avatarUrl: (row.avatar_url as string | null) ?? null,
    onboarded: Boolean(row.onboarded_at),
    createdAt: row.created_at,
  };
}

export type UsernameAnswer = "ok" | "taken" | "invalid" | "reserved";

/** Whether the signed-in person may take a username (theirs is "ok"). */
export async function usernameAvailable(
  supabase: TypedSupabaseClient,
  username: string,
): Promise<UsernameAnswer> {
  const answer = orThrow(
    await supabase.rpc("username_available", { p_username: username }),
  );
  return answer as UsernameAnswer;
}

export type ProfileFields = {
  fullName: string;
  username: string;
  isPrivate: boolean;
};

/** Onboarding, once: all three. */
export async function completeOnboarding(
  supabase: TypedSupabaseClient,
  { fullName, username, isPrivate }: ProfileFields,
) {
  return toResult(
    await supabase.rpc("complete_onboarding", {
      p_full_name: fullName,
      p_username: username,
      p_is_private: isPrivate,
    }),
  );
}

/** Settings: any of the three (a missing one stays as it is). */
export async function updateMyProfile(
  supabase: TypedSupabaseClient,
  fields: Partial<ProfileFields>,
) {
  return toResult(
    await supabase.rpc("update_my_profile", {
      ...(fields.fullName !== undefined
        ? { p_full_name: fields.fullName }
        : {}),
      ...(fields.username !== undefined ? { p_username: fields.username } : {}),
      ...(fields.isPrivate !== undefined
        ? { p_is_private: fields.isPrivate }
        : {}),
    }),
  );
}

/**
 * The name and username on the session too (Supabase Auth's user metadata),
 * so the account menu, which reads the session in the browser (`whoIs`),
 * shows the name they chose rather than their email. Best effort: the
 * profile is the record.
 */
export async function syncSessionName(
  supabase: TypedSupabaseClient,
  { fullName, username }: { fullName?: string; username?: string },
) {
  await supabase.auth
    .updateUser({
      data: {
        ...(fullName ? { full_name: fullName } : {}),
        ...(username ? { username } : {}),
      },
    })
    .catch(() => undefined);
}

export type ProfileCard =
  | {
      /** A private profile the caller may not see: a lock, a masked name. */
      visible: false;
      username: string;
      isPrivate: true;
    }
  | {
      visible: true;
      username: string;
      isPrivate: boolean;
      isMe: boolean;
      fullName: string | null;
      avatarUrl: string | null;
      memberSince: string | null;
      points: number;
      weekPoints: number;
      rank: number | null;
      weekRank: number | null;
      school: string | null;
      /** Minutes on the sign trainers and the theory drill (owner, 2026-12-13). */
      practiceMinutes: number;
      signsGraded: number;
      drillAnswered: number;
    };

/** A learner's page by username (any case), or null when nobody has it. */
export async function getProfileByUsername(
  supabase: TypedSupabaseClient,
  username: string,
): Promise<ProfileCard | null> {
  const rows = orThrow(
    await supabase.rpc("profile_by_username", { p_username: username }),
  );
  const row = rows[0];
  if (!row) return null;
  if (!row.visible)
    return { visible: false, username: row.username, isPrivate: true };
  return {
    visible: true,
    username: row.username,
    isPrivate: row.is_private,
    isMe: row.is_me,
    fullName: (row.full_name as string | null) ?? null,
    avatarUrl: (row.avatar_url as string | null) ?? null,
    memberSince: (row.member_since as string | null) ?? null,
    points: (row.points as number | null) ?? 0,
    weekPoints: (row.week_points as number | null) ?? 0,
    rank: (row.rank as number | null) ?? null,
    weekRank: (row.week_rank as number | null) ?? null,
    school: (row.school_name as string | null) ?? null,
    practiceMinutes: (row.practice_minutes as number | null) ?? 0,
    signsGraded: (row.signs_graded as number | null) ?? 0,
    drillAnswered: (row.drill_answered as number | null) ?? 0,
  };
}
