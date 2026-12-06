/**
 * Words for today's price of DriveRush's own passes (`pass_prices()`, owner
 * 2026-12-06): the su's live offer, such as the launch's KES 10 month.
 */
import type { OwnPassPrice } from "~/database/billing/checkout";

import { daysLeftSaid } from "./months";

/** The offer's badge: its name and the days it has left, when it is on. */
export function offerBadge(
  pass: OwnPassPrice,
  now: number,
): string | undefined {
  if (!pass.offer_label || pass.price_kes >= pass.list_price_kes)
    return undefined;
  return pass.offer_ends_at
    ? `${pass.offer_label} · ${daysLeftSaid(pass.offer_ends_at, now)} left`
    : pass.offer_label;
}

/** The pass a headline leads with: the month (shortest first). */
export function leadPass(prices: OwnPassPrice[]): OwnPassPrice | undefined {
  return prices[0];
}
