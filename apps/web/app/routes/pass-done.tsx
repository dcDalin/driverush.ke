/**
 * `/pass/done`: where Paystack sends the learner after paying
 * (`?reference=dr_…`, plus our `?level=`).
 *
 * We ask Paystack how the payment ended and settle it (the webhook may have
 * done it already; settling twice changes nothing). Then: their pass and its
 * end date, still waiting for the M-Pesa prompt, or it did not go through.
 * Only the learner who started the payment can open it.
 *
 * Each answer is a `PageHero`: the headline, a line, one pill.
 */
import { Button } from "@workspace/ui/components/ui/button";
import {
  SkeletonCard,
  SkeletonGroup,
} from "@workspace/ui/components/ui/skeleton";
import * as React from "react";
import { data, Link } from "react-router";

import { AccountPage, AccountSignIn } from "~/components/account/account-page";
import { Streamed } from "~/components/data/streamed";
import { PageHero } from "~/components/page/page-hero";
import { getMyPayment } from "~/database/billing/checkout";
import { confirmMyPayment } from "~/database/billing/confirm";
import { getMyEntitlement } from "~/database/entitlement/get-my-entitlement";
import { adEvent } from "~/lib/ad-pixels";
import { analytics } from "~/lib/analytics";
import { refreshEntitlement } from "~/lib/auth/entitlement";
import { getRequestClient } from "~/lib/auth/require.server";
import { useSession } from "~/lib/auth/session";
import { levelById } from "~/lib/board/curriculum";
import { BOARD_PATH, levelHref } from "~/lib/board-guides";
import { kenyaDates } from "~/lib/kenya-dates";
import { SITE } from "~/lib/site";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/pass-done";

export function meta() {
  return [
    { title: "Your pass | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

const REFERENCE = /^dr_[A-Za-z0-9_]{1,64}$/;

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const level = url.searchParams.get("level") ?? "";
  const back = levelById(level) ? level : null;
  const reference =
    url.searchParams.get("reference") ?? url.searchParams.get("trxref") ?? "";
  if (!caller.signedIn)
    return data({ state: "signed-out" as const, back }, { headers });
  if (!REFERENCE.test(reference)) {
    return data({ state: "missing" as const, back }, { headers });
  }
  const payment = await getMyPayment(supabase, reference);
  if (!payment) return data({ state: "missing" as const, back }, { headers });

  // Paystack is asked (by Supabase) only when our side has not heard yet:
  // that call is the slow part, so it streams in behind "Confirming your
  // payment".
  const retry = `/pass${back ? `?level=${back}` : ""}`;
  const outcome = stream(
    (async (): Promise<Outcome> => {
      let state: Outcome["state"];
      if (payment.status === "succeeded") state = "paid";
      else if (payment.status === "refunded") state = "refunded";
      else {
        // Supabase asks Paystack (the function `payments`); if it cannot
        // be reached, the page says we are still waiting.
        const confirmed = await confirmMyPayment(supabase, reference);
        state = confirmed.error === null ? confirmed.data.outcome : "waiting";
      }
      const entitlement =
        state === "paid" ? await getMyEntitlement(supabase) : null;
      return {
        state,
        passEndsAt: entitlement?.pass_ends_at ?? null,
        // For the ads' Purchase event (owner, 2026-12-06).
        reference,
        amountKes: payment.amount_kes,
      };
    })(),
  );
  return data(
    { state: "checking" as const, back, retry, outcome },
    { headers },
  );
}

const PURCHASED_KEY = "dr:purchased";

/** True the first time this phone sees the payment `reference`. */
function firstTimeFor(reference: string): boolean {
  try {
    const seen: unknown = JSON.parse(
      localStorage.getItem(PURCHASED_KEY) ?? "[]",
    );
    const refs = Array.isArray(seen) ? seen.map(String) : [];
    if (refs.includes(reference)) return false;
    localStorage.setItem(
      PURCHASED_KEY,
      JSON.stringify([...refs, reference].slice(-20)),
    );
    return true;
  } catch {
    return true;
  }
}

type Outcome = {
  state: "paid" | "waiting" | "failed" | "problem" | "refunded";
  passEndsAt: string | null;
  reference: string;
  amountKes: number;
};

const dateSaid = (iso: string) =>
  kenyaDates({
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));

export default function PassDone({ loaderData }: Route.ComponentProps) {
  const d = loaderData;
  if (d.state !== "checking") return <PassDoneView d={d} />;
  return (
    <Streamed
      resolve={d.outcome}
      fallback={<Confirming />}
      error={<PassDoneView d={{ state: "problem", back: d.back }} />}
    >
      {(o) => <PassDoneView d={{ ...o, back: d.back, retry: d.retry }} />}
    </Streamed>
  );
}

/** While Paystack is asked: the page's frame, and the card's place. */
function Confirming() {
  return (
    <AccountPage>
      <PageHero
        size="md"
        title={
          <>
            Confirming your <em>payment</em>
          </>
        }
        lede="One moment while we check with Paystack."
      />
      <SkeletonGroup
        label="Confirming your payment"
        className="mx-auto w-full max-w-xl px-5"
      >
        <SkeletonCard />
      </SkeletonGroup>
    </AccountPage>
  );
}

type View =
  | { state: "signed-out" | "missing"; back: string | null }
  | (Partial<Outcome> & {
      state: Outcome["state"];
      back: string | null;
      retry?: string;
    });

function PassDoneView({ d }: { d: View }) {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  // The browser's copy of what the learner gets, so the board opens at once.
  React.useEffect(() => {
    if (d.state === "paid" && userId) void refreshEntitlement(userId);
  }, [d.state, userId]);
  // The ads' Purchase, once per payment (its reference is the event id, so
  // a reload never counts twice); nothing without the visitor's Allow.
  const paidRef = "reference" in d ? d.reference : undefined;
  const paidKes = "amountKes" in d ? d.amountKes : undefined;
  React.useEffect(() => {
    if (d.state !== "paid" || !paidRef) return;
    adEvent("Purchase", { value: paidKes, eventId: paidRef });
    // GA's purchase (and PostHog's), once per payment on this phone: GA
    // also drops a repeated transaction_id, PostHog does not.
    if (paidKes === undefined || !firstTimeFor(paidRef)) return;
    analytics.purchased({ reference: paidRef, value: paidKes });
  }, [d.state, paidRef, paidKes]);

  const next = d.back ? levelHref(d.back) : BOARD_PATH;
  const nextLabel = d.back
    ? `Go to level ${levelById(d.back)?.n ?? ""}`.trim()
    : "Go to the board";

  const pill = "rounded-full";
  return (
    <AccountPage>
      {d.state === "signed-out" ? (
        <AccountSignIn
          title={
            <>
              Your <em>pass</em>
            </>
          }
          body="Sign in with the account you paid from to see your pass."
        />
      ) : d.state === "paid" ? (
        <PageHero
          size="md"
          title={
            <>
              You have the <em>full course</em>
            </>
          }
          lede={
            "passEndsAt" in d && d.passEndsAt
              ? `Your pass runs to ${dateSaid(d.passEndsAt)}. Every level and mock test is open.`
              : "Every level and mock test is open."
          }
          actions={
            <Button asChild variant="rush" size="lg" className={pill}>
              <Link to={next} replace>
                {nextLabel}
              </Link>
            </Button>
          }
        />
      ) : d.state === "waiting" ? (
        <PageHero
          size="md"
          title={
            <>
              Waiting for <em>M-Pesa</em>
            </>
          }
          lede="Approve the prompt on your phone with your M-Pesa PIN. This page knows once it goes through."
          actions={
            <Button asChild variant="rush" size="lg" className={pill}>
              <Link to="." reloadDocument>
                Check again
              </Link>
            </Button>
          }
        />
      ) : d.state === "failed" ? (
        <PageHero
          size="md"
          title={
            <>
              The payment did <em>not go through</em>
            </>
          }
          lede="Nothing was taken. You can try again, by M-Pesa or card."
          actions={
            <Button asChild variant="rush" size="lg" className={pill}>
              <Link to={("retry" in d && d.retry) || "/pass"}>Try again</Link>
            </Button>
          }
        />
      ) : d.state === "problem" || d.state === "refunded" ? (
        <PageHero
          size="md"
          title={
            d.state === "refunded" ? (
              <>
                This payment was <em>refunded</em>
              </>
            ) : (
              <>
                We need to look at <em>this payment</em>
              </>
            )
          }
          lede={
            <>
              {d.state === "refunded"
                ? "The money went back to you, so this pass is off."
                : "Paystack has your payment, but our side could not add your pass. Write to us and we will sort it out."}{" "}
              <a
                className="font-semibold text-ink underline decoration-rush decoration-2 underline-offset-4"
                href={`mailto:${SITE.contact.email}`}
              >
                {SITE.contact.email}
              </a>
            </>
          }
        />
      ) : (
        <PageHero
          size="md"
          title={
            <>
              No payment <em>here</em>
            </>
          }
          lede="This link is not for a payment on this account."
          actions={
            <Button asChild variant="rush" size="lg" className={pill}>
              <Link to="/pass">See the passes</Link>
            </Button>
          }
        />
      )}
    </AccountPage>
  );
}
