/**
 * A school's deal in the app (owner, 2026-12-03): which deal is in force,
 * mirroring `private.current_deal` (the latest that has started, by Kenyan
 * date; one past its end holds until a new one), and where each stands.
 * The words are shared with the email and the PDF (`~emails/deal-words.ts`).
 */
import type { SchoolDeal } from "~/database/billing/deals";

export {
  agreementFileName,
  agreementTitle,
  daySaid,
  dealLines,
  exampleLine,
  kesSaid,
  minPriceOf,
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

/** A moment (timestamptz) as its Kenyan day: "3 December 2026". */
export function momentSaid(iso: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

/** Whether a share leaves the school's price below its minimum. */
export function priceTooLow(
  priceKes: number | null | undefined,
  shareKes: number,
  minSchoolShareKes: number,
) {
  return (
    priceKes != null &&
    Number.isFinite(shareKes) &&
    priceKes < shareKes + minSchoolShareKes
  );
}

/**
 * What the school keeps at least, above DriveRush's share (the plan's
 * min_school_share_kes), read from its pass info: its minimum less the share.
 */
export function minSchoolShareOf(
  info: { min_price_kes: number; driverush_share_kes: number } | null,
) {
  return info ? info.min_price_kes - info.driverush_share_kes : 50;
}
