/**
 * The launch offer banner's words (`components/pass/offer-banner.tsx`,
 * owner 2026-12-08): the lines that take turns under the price, and its
 * button. An offer that ends over Christmas dresses up for it (owner,
 * 2026-12-11: the KES 10 month ends on 31 Dec).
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

/**
 * An offer whose last day falls between 1 Dec and 6 Jan in Nairobi is a
 * Christmas one: the banner wears lights, snow and Santa. Read from the
 * offer, not the clock, so server and browser draw the same.
 */
export function isChristmasOffer(endsAt: string | null): boolean {
  if (!endsAt) return false;
  // Nairobi is UTC+3 all year; the last day is the moment before the end.
  const last = new Date(Date.parse(endsAt) - 1 + 3 * 3_600_000);
  const month = last.getUTCMonth() + 1;
  return month === 12 || (month === 1 && last.getUTCDate() <= 6);
}

/** The lines that take turns under the price: why pay now. */
export function nudgeLines(offer: {
  price_kes: number;
  list_price_kes: number;
  offer_ends_at: string | null;
}): string[] {
  return [
    isChristmasOffer(offer.offer_ends_at)
      ? "Unwrap every level, all theory, 145 signs."
      : "Every board level, all theory, 145 road signs.",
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
