/**
 * The month pass's live offer, in the browser (owner, 2026-12-06): read from
 * `/api/pass-offer` (prerendered pages cannot carry it), at most every five
 * minutes, shared by every component that asks. Null while it loads, when there is no
 * offer, or when the read fails: the page then simply shows no offer.
 */
import * as React from "react";

import type { OwnPassPrice } from "~/database/billing/checkout";

export const PASS_OFFER_PATH = "/api/pass-offer";

/** A read serves a visit for five minutes, then the next page asks again. */
const FRESH_MS = 5 * 60_000;
let request: Promise<OwnPassPrice[]> | null = null;
let askedAt = 0;

function readPrices(): Promise<OwnPassPrice[]> {
  if (request && Date.now() - askedAt > FRESH_MS) request = null;
  if (!request) askedAt = Date.now();
  request ??= fetch(PASS_OFFER_PATH, { credentials: "omit" })
    .then((r) => (r.ok ? r.json() : { prices: [] }))
    .then((body: { prices?: OwnPassPrice[] }) => body.prices ?? [])
    .catch(() => {
      request = null;
      return [];
    });
  return request;
}

/** The month pass when an offer runs on it now, else null. */
export function liveMonthOffer(
  prices: OwnPassPrice[],
  now: number,
): OwnPassPrice | null {
  const month = prices.find((p) => p.months === 1);
  if (!month || !month.offer_id || month.price_kes >= month.list_price_kes)
    return null;
  if (month.offer_ends_at && Date.parse(month.offer_ends_at) <= now)
    return null;
  return month;
}

export function usePassOffer(): OwnPassPrice | null {
  const [offer, setOffer] = React.useState<OwnPassPrice | null>(null);
  React.useEffect(() => {
    let live = true;
    void readPrices().then((prices) => {
      if (live) setOffer(liveMonthOffer(prices, Date.now()));
    });
    return () => {
      live = false;
    };
  }, []);
  return offer;
}

/** "3d 4h", "4h 12m", "12m": what is left of an offer. */
export function countdownSaid(endsAt: string, now: number): string {
  const ms = Math.max(0, Date.parse(endsAt) - now);
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${Math.max(1, minutes)}m`;
}
