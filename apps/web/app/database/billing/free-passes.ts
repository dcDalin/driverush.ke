/**
 * Free passes the DriveRush su emails to people trying DriveRush before
 * they bring schools on (owner, 2026-12-18): one email each, taken up only
 * by an account with that confirmed email, as free time on their own track.
 * The su's list and changes (the database checks private.is_su again), and
 * the person's own page. Reads throw, writes return a `Result`.
 */
import { orThrow, type Result, toResult } from "../result";
import type { FunctionReturns, TypedSupabaseClient } from "../types";

export type FreePassState = "waiting" | "expired" | "accepted" | "withdrawn";

type FreePassColumns = FunctionReturns<"admin_free_passes">[number];
type MaybeEmpty =
  | "full_name"
  | "closed_at"
  | "invited_by_name"
  | "accepted_by"
  | "accepted_by_name"
  | "pass_ends_at";
export type FreePassRow = Omit<FreePassColumns, MaybeEmpty | "state"> & {
  [K in MaybeEmpty]: FreePassColumns[K] | null;
} & { state: FreePassState };

/** su: every free pass, newest first. */
export async function listFreePasses(
  supabase: TypedSupabaseClient,
): Promise<FreePassRow[]> {
  return orThrow(await supabase.rpc("admin_free_passes")) as FreePassRow[];
}

/** su: emails one person a free pass. The invite's id out. */
export async function sendFreePass(
  supabase: TypedSupabaseClient,
  input: {
    email: string;
    fullName: string | null;
    months: number;
    note: string;
  },
): Promise<Result<string | null>> {
  return toResult(
    await supabase.rpc("admin_send_free_pass", {
      p_email: input.email,
      // The database keeps no name for an empty one.
      p_full_name: input.fullName ?? "",
      p_months: input.months,
      p_note: input.note,
    }),
  );
}

/** su: sends a waiting free pass again, open another 7 days. */
export async function resendFreePass(
  supabase: TypedSupabaseClient,
  inviteId: string,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("admin_resend_free_pass", { p_invite_id: inviteId }),
  ) as Result<null>;
}

/** su: withdraws a waiting free pass. */
export async function withdrawFreePass(
  supabase: TypedSupabaseClient,
  inviteId: string,
): Promise<Result<null>> {
  return toResult(
    await supabase.rpc("admin_withdraw_free_pass", { p_invite_id: inviteId }),
  ) as Result<null>;
}

export type MyFreePass = {
  /** Sent to the caller's own confirmed email. */
  for_me: boolean;
  /** "m****@gmail.com": where it went, for someone signed in as another. */
  email_hint: string;
  full_name: string | null;
  months: number;
  state: FreePassState;
  expires_at: string;
  /** Once taken up by the caller: when their free time ends. */
  pass_ends_at: string | null;
};

/** One free pass as its page shows it to the caller; null for none. */
export async function getMyFreePass(
  supabase: TypedSupabaseClient,
  inviteId: string,
): Promise<MyFreePass | null> {
  const rows = orThrow(
    await supabase.rpc("free_pass_for_me", { p_invite_id: inviteId }),
  );
  return (rows[0] as MyFreePass | undefined) ?? null;
}

/** The caller starts a free pass sent to their email: when it ends. */
export async function acceptFreePass(
  supabase: TypedSupabaseClient,
  inviteId: string,
): Promise<Result<{ endsAt: string } | null>> {
  const result = toResult(
    await supabase.rpc("accept_free_pass", { p_invite_id: inviteId }),
  );
  if (result.error) return result;
  const row = result.data?.[0];
  return { data: row ? { endsAt: row.ends_at } : null, error: null };
}
