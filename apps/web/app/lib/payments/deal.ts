/**
 * A school's deal in the app (owner, 2026-12-03; a percentage of each
 * pass's price since 2026-12-06): which deal is in force,
 * mirroring `private.current_deal` (the latest that has started, by Kenyan
 * date; one past its end holds until a new one), and where each stands.
 * The words are shared with the email and the PDF (`~emails/deal-words.ts`).
 */
import type { SchoolDeal } from "~/database/billing/deals";

export {
  agreementFileName,
  agreementTitle,
  cutOf,
  daySaid,
  dealLines,
  dealSubject,
  exampleLine,
  keepsSaid,
  kesSaid,
  LIVE_LOCK_DAYS,
  momentSaid,
  percentSaid,
  totalPercent,
} from "~emails/deal-words.ts";

/** Today in Kenya, YYYY-MM-DD. */
export function kenyaToday(now = new Date()): string {
  // en-CA prints dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

type Dated = Pick<SchoolDeal, "starts_on" | "created_at">;

/** Newest first: the later start, then the later one set. */
export function byNewest<T extends Dated>(a: T, b: T) {
  return (
    b.starts_on.localeCompare(a.starts_on) ||
    b.created_at.localeCompare(a.created_at)
  );
}

/** The deal in force today: the latest that has started. */
export function currentDeal<T extends Dated>(
  deals: readonly T[],
  today = kenyaToday(),
): T | null {
  return (
    [...deals].filter((d) => d.starts_on <= today).sort(byNewest)[0] ?? null
  );
}

/**
 * Whether the deal in force has its owner's yes (owner, 2026-12-11): until
 * it does, the school takes no new students. No deal yet counts as yes.
 * Mirrors `private.school_deal_accepted`.
 */
export function dealAccepted<
  T extends Dated & { acknowledged_at: string | null },
>(deals: readonly T[], today = kenyaToday()): boolean {
  const deal = currentDeal(deals, today);
  return !deal || deal.acknowledged_at !== null;
}

/** A deal set to start later, the soonest first (staff may set one ahead). */
export function upcomingDeal<T extends Dated>(
  deals: readonly T[],
  today = kenyaToday(),
): T | null {
  return (
    [...deals]
      .filter((d) => d.starts_on > today)
      .sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0] ?? null
  );
}

export type DealState = "in-force" | "upcoming" | "ended" | "replaced";

/** Where one deal stands among the school's deals today. */
export function dealState(
  deal: Dated & Pick<SchoolDeal, "id" | "ends_on">,
  deals: readonly (Dated & Pick<SchoolDeal, "id">)[],
  today = kenyaToday(),
): DealState {
  if (deal.starts_on > today) return "upcoming";
  if (currentDeal(deals, today)?.id === deal.id) {
    return deal.ends_on <= today ? "ended" : "in-force";
  }
  return "replaced";
}

export const DEAL_STATE_LABEL: Record<DealState, string> = {
  "in-force": "In force",
  upcoming: "Starts later",
  // The latest deal past its end still holds until a new one is set.
  ended: "Past its end, still in force",
  replaced: "Replaced",
};
