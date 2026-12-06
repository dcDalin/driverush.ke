/**
 * Where a price offer stands (owner, 2026-12-06): scheduled, live, ended or
 * stopped, as the database's `private.current_price` decides it.
 */
export type OfferState = "scheduled" | "live" | "ended" | "stopped";

export function offerState(
  offer: {
    starts_at: string;
    ends_at: string | null;
    stopped_at: string | null;
  },
  now: number,
): OfferState {
  if (offer.stopped_at && Date.parse(offer.stopped_at) <= now) return "stopped";
  if (offer.ends_at && Date.parse(offer.ends_at) <= now) return "ended";
  if (Date.parse(offer.starts_at) > now) return "scheduled";
  return "live";
}
