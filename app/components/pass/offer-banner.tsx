/**
 * The launch offer's bar (owner, 2026-12-06): under the site's top bar while
 * the su runs an offer on the month pass, "Launch month: your first month
 * for KES 10 (was KES 1,200). Ends in 3d 4h." with one link to /pass. The
 * price comes from `/api/pass-offer` in the browser (pages are prerendered),
 * so it shows nothing until it knows, nothing with no offer, nothing to a
 * learner whose pass already runs, and nothing once closed this visit.
 */
import * as React from "react";
import { Link, useLocation } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, CloseIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { useEntitlement } from "~/lib/auth/entitlement";
import { countdownSaid, usePassOffer } from "~/lib/pass/use-pass-offer";

const CLOSED_KEY = "dr:offer-bar-closed";

/** Pages that say the offer themselves. */
const SAYS_IT = new Set(["/start", "/pass"]);

export function OfferBanner() {
  const { pathname } = useLocation();
  const offer = usePassOffer();
  const entitlement = useEntitlement();
  const [closed, setClosed] = React.useState(true);
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    try {
      setClosed(sessionStorage.getItem(CLOSED_KEY) === offer?.offer_id);
    } catch {
      setClosed(false);
    }
  }, [offer?.offer_id]);
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  if (!offer || closed || entitlement?.full_access || SAYS_IT.has(pathname))
    return null;
  if (offer.offer_ends_at && Date.parse(offer.offer_ends_at) <= now)
    return null;
  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, offer.offer_id ?? "");
    } catch {
      // Private mode: closed for this page only.
    }
  };
  return (
    <aside
      aria-label="Offer"
      data-offer-banner
      className="mx-auto mt-2 flex w-[calc(100%-1.5rem)] max-w-3xl items-center gap-2 rounded-2xl border border-rush/30 bg-rush/10 py-1.5 pr-1.5 pl-4 text-[14px] leading-snug text-ink sm:w-[calc(100%-3rem)]"
    >
      <p className="m-0 min-w-0 flex-1 text-pretty">
        <strong className="font-semibold">{offer.offer_label}:</strong> your
        first month for{" "}
        <strong className="font-semibold tabular-nums">
          {kes(offer.price_kes)}
        </strong>{" "}
        <s className="text-ink-3 tabular-nums">{kes(offer.list_price_kes)}</s>
        {offer.offer_ends_at ? (
          <span className="text-ink-2 tabular-nums">
            {" "}
            · ends in {countdownSaid(offer.offer_ends_at, now)}
          </span>
        ) : null}
      </p>
      <Button
        asChild
        variant="rush"
        size="sm"
        className="shrink-0 rounded-full"
      >
        <Link to="/pass" prefetch="intent">
          Get it
          <Icon icon={ArrowRightIcon} size={14} />
        </Link>
      </Button>
      <Button
        type="button"
        variant="quiet"
        size="icon-sm"
        className="shrink-0 rounded-full"
        aria-label="Close the offer"
        onClick={close}
      >
        <Icon icon={CloseIcon} size={16} />
      </Button>
    </aside>
  );
}
