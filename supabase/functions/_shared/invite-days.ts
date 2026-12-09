/**
 * How long an invite stays open and how a day reads, shared by the site and
 * the emails the Edge Function `notification-emails` sends (owner,
 * 2026-12-01): INVITE_DAYS mirrors the database's `private.invite_lifetime()`
 * (a parity test holds them together), REWARD_DAYS the free days a learner
 * earns for a friend's pass (`referrals/functions/referrals.sql`).
 */
export const INVITE_DAYS = 7;
export const REWARD_DAYS = 7;

const DAY = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});

/** "8 Dec": a day as the school reads it. */
export function inviteDay(iso: string) {
  return DAY.format(new Date(iso));
}
