/**
 * Invites and where they stand (owner, 2026-12-01). Every invite, a
 * student's to join a school or a person's onto its team, stays open
 * INVITE_DAYS after it was last sent: the database's
 * `private.invite_lifetime()` (supabase/schemas/_private/limits.sql; a
 * parity test holds them together). Sending it again opens it again.
 */
export const INVITE_DAYS = 7;

export type InviteStatus =
  "waiting" | "expired" | "accepted" | "declined" | "withdrawn";

/** The Invites page's status filter, in the order a school cares. */
export const INVITE_STATUSES: readonly { value: string; label: string }[] = [
  { value: "all", label: "Every invite" },
  { value: "waiting", label: "Waiting for an answer" },
  { value: "expired", label: "Expired" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
  { value: "withdrawn", label: "Withdrawn" },
];

export const INVITE_KINDS: readonly { value: string; label: string }[] = [
  { value: "all", label: "Students and team" },
  { value: "student", label: "Students" },
  { value: "team", label: "Team" },
];

/** The badge for a status: its words and its colour. */
export function statusBadge(status: string): {
  label: string;
  variant: "amber" | "outline" | "rush" | "green";
} {
  switch (status) {
    case "waiting":
      return { label: "Waiting", variant: "amber" };
    case "expired":
      return { label: "Expired", variant: "rush" };
    case "accepted":
      return { label: "Accepted", variant: "green" };
    case "declined":
      return { label: "Declined", variant: "outline" };
    default:
      return { label: "Withdrawn", variant: "outline" };
  }
}

const DAY = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});

/** "8 Dec": a day as the school reads it. */
export function inviteDay(iso: string) {
  return DAY.format(new Date(iso));
}

/**
 * When a waiting invite closes, or when an expired one did: "Expires today",
 * "Expires in 3 days (8 Dec)", "Expired on 1 Dec". Nothing for the rest.
 */
export function expiryWords(
  invite: { status: string; expires_at: string },
  now = Date.now(),
): string | null {
  const at = Date.parse(invite.expires_at);
  if (invite.status === "expired")
    return `Expired on ${inviteDay(invite.expires_at)}`;
  if (invite.status !== "waiting") return null;
  const days = Math.ceil((at - now) / 864e5);
  if (days <= 1)
    return `Expires ${at - now < 864e5 / 2 ? "today" : "tomorrow"}`;
  return `Expires in ${days} days (${inviteDay(invite.expires_at)})`;
}

/** "Sent 8 Dec", or "Sent 3 times, last on 8 Dec". */
export function sentWords(invite: {
  sent_count: number;
  last_sent_at: string;
}) {
  return invite.sent_count > 1
    ? `Sent ${invite.sent_count} times, last on ${inviteDay(invite.last_sent_at)}`
    : `Sent ${inviteDay(invite.last_sent_at)}`;
}

/**
 * How many invites a page of the Invites list will count, from the quick
 * counts (owner, 2026-12-05: the waiting list holds that many rows): known
 * for every invite or one status; a kind or a search is not counted ahead.
 */
export function expectedInvites(
  counts: Partial<Record<string, number>>,
  p: { status: string; kind: string; q: string | null },
): number | null {
  if (p.kind !== "all" || p.q) return null;
  if (p.status === "all")
    return Object.values(counts).reduce<number>((sum, n) => sum + (n ?? 0), 0);
  return counts[p.status] ?? 0;
}
