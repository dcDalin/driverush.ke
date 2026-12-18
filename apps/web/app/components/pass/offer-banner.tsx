/**
 * The launch offer's banner (owner, 2026-12-06; redrawn 2026-12-08): under
 * the site's top bar while the su runs an offer on the month pass. A red
 * card: "Launch offer", the price dropping from the list price to the
 * offer's with a little burst, a live countdown to the offer's end, one
 * line at a time of why ("Less than a chapati."), and "Pay 10 bob", which
 * nudges every few seconds, to /pass. A shine crosses it now and then.
 *
 * It is in the page from the first paint (`usePassOffer`: the root
 * loader's prices, then `/api/pass-offer`), so it never pushes the page
 * down (owner, 2026-12-10). It shows nothing with no offer, nothing on the
 * pages that say the offer themselves, and is hidden before the first paint
 * (a head script in `root.tsx`, `html[data-offer-hidden]`) for a learner
 * whose pass runs (`dr:has-pass`, kept here) or who closed it this visit.
 * Motion is CSS only (`offer-banner.css`), and still for reduced motion.
 *
 * An offer that ends over the holidays wears Christmas (owner, 2026-12-11;
 * `isChristmasOffer`, `offer-christmas.tsx`): "Christmas offer" on the badge,
 * a Santa hat on the price, twinkling lights along the top, snow, and Santa's
 * sleigh crossing now and then.
 */

import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CloseIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link, useLocation } from "react-router";

import { kes } from "~/components/account/pass-offers";
import {
  ChristmasLights,
  ChristmasSleigh,
  ChristmasSnow,
  SantaHat,
} from "~/components/pass/offer-christmas";
import { OfferCountdown } from "~/components/pass/offer-countdown";
import { analytics } from "~/lib/analytics";
import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { countdownParts, useNow } from "~/lib/pass/countdown";
import {
  isChristmasOffer,
  nudgeLines,
  payLabel,
} from "~/lib/pass/offer-banner";
import { usePassOffer } from "~/lib/pass/use-pass-offer";

const CLOSED_KEY = "dr:offer-bar-closed";
const HAS_PASS_KEY = "dr:has-pass";

/** Shows the banner again (the head script hid it before the first paint). */
function unhide() {
  delete document.documentElement.dataset.offerHidden;
}

/** Pages that say the offer themselves. */
const SAYS_IT = new Set(["/start", "/pass"]);

/** The sparks the price throws as it lands: where each flies. */
const SPARKS = [
  [-26, -18],
  [-8, -26],
  [14, -24],
  [30, -12],
  [28, 12],
  [-24, 14],
] as const;

export function OfferBanner() {
  const { pathname } = useLocation();
  const offer = usePassOffer();
  const entitlement = useEntitlement();
  const session = useSession();
  const signedIn = session.status === "signed-in";
  // Server and browser draw the same first: the closed flag, the pass and
  // the time are read once mounted (the head script hid it already).
  const [closed, setClosed] = React.useState(false);
  const now = useNow(60_000);
  React.useEffect(() => {
    try {
      const shut = sessionStorage.getItem(CLOSED_KEY) === offer?.offer_id;
      setClosed(shut);
      // An older offer was closed: this one shows (unless a pass runs).
      if (
        !shut &&
        sessionStorage.getItem(CLOSED_KEY) !== null &&
        localStorage.getItem(HAS_PASS_KEY) !== "1"
      ) {
        unhide();
      }
    } catch {
      setClosed(false);
    }
  }, [offer?.offer_id]);
  const paid = Boolean(entitlement?.full_access);
  React.useEffect(() => {
    // Signed out, or an answer about the pass: the flag follows it.
    if (session.status === "loading") return;
    if (session.status === "signed-in" && entitlement === null) return;
    try {
      if (paid) localStorage.setItem(HAS_PASS_KEY, "1");
      else if (localStorage.getItem(HAS_PASS_KEY) !== null) {
        localStorage.removeItem(HAS_PASS_KEY);
        if (sessionStorage.getItem(CLOSED_KEY) === null) unhide();
      }
    } catch {
      // Private mode: the next page decides again.
    }
  }, [paid, entitlement, session.status]);
  const shows =
    offer !== null &&
    !closed &&
    !(now !== null && paid) &&
    // A prerendered page is built as `/start/`: the slash never counts.
    !SAYS_IT.has(pathname.replace(/(.)\/+$/, "$1")) &&
    !(
      now !== null &&
      offer.offer_ends_at &&
      Date.parse(offer.offer_ends_at) <= now
    );
  // Once a visit (the frame stays mounted between pages).
  const told = React.useRef(false);
  React.useEffect(() => {
    // Counted once the flags are read (`now` is set after mount) and only
    // if the head script left it visible.
    if (!shows || now === null || told.current) return;
    if (document.documentElement.dataset.offerHidden !== undefined) return;
    told.current = true;
    analytics.offerShown({ surface: "launch_bar", signed_in: signedIn });
  }, [shows, now, signedIn]);
  if (!shows || !offer) return null;

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, offer.offer_id ?? "");
    } catch {
      // Private mode: closed for this page only.
    }
  };
  const lastDay =
    now !== null &&
    offer.offer_ends_at !== null &&
    countdownParts(offer.offer_ends_at, now).lastDay;
  const lines = nudgeLines(offer);
  const christmas = isChristmasOffer(offer.offer_ends_at);
  const label = lastDay
    ? "Last day"
    : christmas
      ? "Christmas offer"
      : (offer.offer_label ?? "Launch offer");

  return (
    <aside
      aria-label={christmas ? "Christmas offer" : "Launch offer"}
      data-offer-banner
      data-christmas={christmas || undefined}
      className="dr-offer-bar relative mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-3xl overflow-hidden rounded-2xl bg-linear-to-br from-rush to-rush-deep text-white shadow-[0_3px_0_0_var(--rush-lip)] sm:w-[calc(100%-3rem)]"
    >
      {christmas ? (
        <>
          <ChristmasSnow />
          <ChristmasSleigh />
          <ChristmasLights />
        </>
      ) : null}
      <div
        className={cn(
          "relative z-[1] flex flex-wrap items-center gap-x-4 gap-y-2.5 py-2.5 pr-2.5 pl-4",
          christmas && "pt-4",
        )}
      >
        <div className="min-w-0 flex-1 basis-56 max-sm:pr-8">
          <p className="m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase ring-1 ring-white/25">
              <span className="relative flex size-2">
                <span className="dr-offer-ping absolute inline-flex size-full rounded-full bg-white/80" />
                <span className="relative inline-flex size-2 rounded-full bg-white" />
              </span>
              {label}
            </span>
            <span className="inline-flex items-baseline gap-2">
              <span className="text-[14px] font-medium text-white/90">
                Full course for
              </span>
              <strong className="relative inline-flex items-baseline font-money text-[22px] leading-none font-bold tracking-tight">
                <span className="sr-only">{kes(offer.price_kes)}</span>
                {christmas ? (
                  <SantaHat className="dr-xmas-hat absolute -top-[11px] -left-[8px] z-[1] w-[20px]" />
                ) : null}
                <span aria-hidden className="dr-offer-price">
                  KES{" "}
                  <span
                    className="dr-offer-drop"
                    style={
                      {
                        "--dr-from": offer.list_price_kes,
                        "--dr-to": offer.price_kes,
                      } as React.CSSProperties
                    }
                  />
                </span>
                <span aria-hidden className="dr-offer-sparks">
                  {SPARKS.map(([x, y], i) => (
                    <span
                      key={i}
                      className="dr-offer-spark"
                      style={
                        {
                          "--dx": `${x}px`,
                          "--dy": `${y}px`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </span>
              </strong>
              <s className="text-[13px] font-semibold text-white/65 tabular-nums">
                <span className="sr-only">was </span>
                <Money>{kes(offer.list_price_kes)}</Money>
              </s>
            </span>
          </p>
          <p className="dr-offer-lines m-0 mt-1 grid text-[13px] leading-snug text-white/85">
            {lines.map((line, i) => (
              <span
                key={line}
                className="dr-offer-line [grid-area:1/1]"
                style={{ "--dr-line": i } as React.CSSProperties}
                aria-hidden={i > 0}
              >
                {line}
              </span>
            ))}
          </p>
        </div>
        <div className="flex items-center gap-2.5 max-sm:w-full max-sm:justify-between">
          {offer.offer_ends_at ? (
            <OfferCountdown endsAt={offer.offer_ends_at} tone="rush" />
          ) : null}
          <span className="dr-offer-nudge inline-flex">
            <Button
              asChild
              variant="paper"
              size="sm"
              className="rounded-full border-white bg-white font-bold text-rush-deep hover:bg-white hover:brightness-95"
            >
              <Link
                to="/pass"
                prefetch="intent"
                onClick={() =>
                  analytics.offerClicked({
                    surface: "launch_bar",
                    signed_in: signedIn,
                  })
                }
              >
                {payLabel(offer.price_kes)}
                <Icon icon={ArrowRightIcon} size={14} className="dr-arrow" />
              </Link>
            </Button>
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={cn(
            "shrink-0 rounded-full text-white/80 hover:bg-white/15 hover:text-white",
            "max-sm:absolute max-sm:top-1.5 max-sm:right-1.5",
          )}
          aria-label="Close the offer"
          onClick={close}
        >
          <Icon icon={CloseIcon} size={16} />
        </Button>
      </div>
    </aside>
  );
}
