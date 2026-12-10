/**
 * The launch offer banner's words (`components/pass/offer-banner.tsx`,
 * owner 2026-12-08): the lines that take turns under the price, and its
 * button.
 */
import { kenyaDate } from "~/lib/kenya-dates";
const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

/** The offer's last day in Nairobi ("31 Dec"): it ends at midnight after it. */
export function lastDaySaid(endsAt: string): string {
  return kenyaDate(new Date(Date.parse(endsAt) - 1), {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Nairobi",
  });
}

/** The lines that take turns under the price: why pay now. */
export function nudgeLines(offer: {
  price_kes: number;
  list_price_kes: number;
  offer_ends_at: string | null;
}): string[] {
  return [
    "Every board level, all theory, 83 road signs.",
    // A chapati is about KES 20 to 30 at a kibanda. Always three lines:
    // the banner's CSS takes turns in thirds.
    offer.price_kes <= 20
      ? "Less than a chapati. Seriously."
      : "Once, for a month. No subscription.",
    offer.offer_ends_at
      ? `Back to ${kes(offer.list_price_kes)} after ${lastDaySaid(offer.offer_ends_at)}.`
      : `Usually ${kes(offer.list_price_kes)}.`,
  ];
}

/** "Pay 10 bob" while the price is pocket change, else "Get it". */
export function payLabel(price: number): string {
  return price < 100 ? `Pay ${price} bob` : "Get it";
}
