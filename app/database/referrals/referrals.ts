/**
 * Learner invites (owner, 2026-12-03; `docs/invites.md`): the signed-in
 * learner's link, friends and days (`my_referrals`), recording who invited
 * a new account (`claim_referral`), and the console's numbers
 * (`admin_referral_stats`). The reward itself is given and taken back by
 * the payment flow in the database (`settle_payment`, `refund_payment`),
 * never from here.
 */
import { orThrow, toResult } from "../result";
import type { TypedSupabaseClient } from "../types";

export type InvitedFriend = {
  /** As the leaderboards name them ("Mark K."): never an email. */
  name: string;
  joinedAt: string;
  /** When their pass earned the days; null until they buy one. */
  paidAt: string | null;
};

export type MyReferrals = {
  code: string;
  joined: number;
  paid: number;
  daysEarned: number;
  friends: InvitedFriend[];
};

function asFriends(value: unknown): InvitedFriend[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.name !== "string" || typeof row.joined_at !== "string")
      return [];
    return [
      {
        name: row.name,
        joinedAt: row.joined_at,
        paidAt: typeof row.paid_at === "string" ? row.paid_at : null,
      },
    ];
  });
}

export async function getMyReferrals(
  supabase: TypedSupabaseClient,
): Promise<MyReferrals> {
  const rows = orThrow(await supabase.rpc("my_referrals"));
  const row = rows[0];
  if (!row) throw new Error("No profile for this account.");
  return {
    code: row.invite_code,
    joined: row.friends_joined,
    paid: row.friends_paid,
    daysEarned: row.days_earned,
    friends: asFriends(row.friends),
  };
}

/** The database's refusals of a claim: final, so the cookie can go. */
export const CLAIM_REFUSALS = [
  "invite_unknown",
  "invite_self",
  "invite_already",
  "invite_too_late",
] as const;
export type ClaimRefusal = (typeof CLAIM_REFUSALS)[number];

export type ClaimOutcome =
  | { status: "claimed"; inviter: string }
  | { status: "refused"; reason: ClaimRefusal; message: string }
  /** Anything else (offline, a fault): worth asking again later. */
  | { status: "failed"; message: string };

/** Records who invited the caller, from the code their link carried. */
export async function claimReferral(
  supabase: TypedSupabaseClient,
  code: string,
): Promise<ClaimOutcome> {
  const response = await supabase.rpc("claim_referral", { p_code: code });
  const result = toResult(response);
  if (!response.error)
    return { status: "claimed", inviter: response.data ?? "your friend" };
  const reason = CLAIM_REFUSALS.find((r) => r === response.error.message);
  return reason
    ? { status: "refused", reason, message: result.error ?? "" }
    : { status: "failed", message: result.error ?? "" };
}

export type ReferralStats = {
  joined: number;
  paid: number;
  daysGranted: number;
  reversed: number;
  inviters: number;
};

export async function getReferralStats(
  supabase: TypedSupabaseClient,
  days: number,
): Promise<ReferralStats> {
  const rows = orThrow(
    await supabase.rpc("admin_referral_stats", { p_days: days }),
  );
  const row = rows[0];
  return {
    joined: row?.joined ?? 0,
    paid: row?.paid ?? 0,
    daysGranted: row?.days_granted ?? 0,
    reversed: row?.reversed ?? 0,
    inviters: row?.inviters ?? 0,
  };
}
