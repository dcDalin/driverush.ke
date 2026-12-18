/**
 * `/console/pricing`: the prices the DriveRush su runs (owner, 2026-12-06),
 * su only. DriveRush's own passes (a calendar month, three months) with
 * their list price and the offer live now, the price offers (the launch's
 * KES 10 month: live, scheduled, ended), the school pass's terms (the
 * self-enrolment fee, a new school's deal percentage, the lowest school
 * price), and
 * DriveRush's own audit trail. Every change is a modal route over the page
 * (`pricing/price/:code`, `pricing/offer`, `pricing/offer/:offerId/stop`,
 * `pricing/terms`). A school's own price is never set here: it is its
 * owner's.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { EditIcon, PlusIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import { data, Link, Outlet } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { NothingHere } from "~/components/school/signed-out";
import {
  getPricing,
  listPlatformAudit,
  listPriceOffers,
  type PlatformAuditEvent,
  type PriceOffer,
} from "~/database/billing/pricing";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { offerState } from "~/lib/console/pricing";
import { kenyaDates } from "~/lib/kenya-dates";
import { passLengthTitle } from "~/lib/pass/months";

import type { Route } from "./+types/pricing";

export function meta() {
  return [
    { title: "Pricing | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, context: router }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok) return data(GATED, { headers });
  if (!gate.su) return data({ su: false as const }, { headers });
  const [pricing, offers, audit] = await Promise.all([
    getPricing(supabase),
    listPriceOffers(supabase),
    listPlatformAudit(supabase),
  ]);
  return data(
    { su: true as const, ...pricing, offers, audit, now: Date.now() },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

const when = (iso: string) =>
  kenyaDates({
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

const monthsOf = (period: string) => {
  const years = /(\d+)\s+year/.exec(period);
  const months = /(\d+)\s+mon/.exec(period);
  return (
    (years ? Number(years[1]) * 12 : 0) + (months ? Number(months[1]) : 0) || 1
  );
};

export default function ConsolePricing({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (!loaderData.su) {
    return (
      <NothingHere
        title="Su only"
        body="Only a DriveRush su sees and changes prices."
      />
    );
  }
  const { plans, terms, offers, audit, now } = loaderData;
  const planName = new Map(
    plans.map((p) => [p.id, passLengthTitle(monthsOf(p.period))]),
  );
  return (
    <>
      <PageHeader
        title="Pricing"
        description="DriveRush's own passes, their offers and the school pass's terms. A change applies to the next checkout; a payment already started keeps its price and length."
        actions={
          <Button asChild variant="rush">
            <Link to="/console/pricing/offer" preventScrollReset>
              <Icon icon={PlusIcon} size={18} />
              New offer
            </Link>
          </Button>
        }
      />

      <Section
        title="Own passes"
        description="Calendar months. The list price shows struck out beside a live offer."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {plans.map((plan) => {
            const live = offers.find(
              (o) => o.plan_id === plan.id && offerState(o, now) === "live",
            );
            return (
              <StatTile
                key={plan.id}
                label={`${passLengthTitle(monthsOf(plan.period))} · ${plan.code}`}
                value={
                  <Money>{kes(live ? live.price_kes : plan.price_kes)}</Money>
                }
                note={
                  <span className="flex flex-wrap items-center gap-2">
                    {live ? (
                      <>
                        <s>
                          <Money>{kes(plan.price_kes)}</Money>
                        </s>{" "}
                        {live.label}
                        {live.ends_at ? `, to ${when(live.ends_at)}` : ""}
                      </>
                    ) : (
                      "List price, no offer"
                    )}
                    <Link
                      to={`/console/pricing/price/${plan.code}`}
                      preventScrollReset
                      className="inline-flex items-center gap-1 font-medium text-ink underline-offset-4 hover:underline"
                    >
                      <Icon icon={EditIcon} size={14} />
                      Change price
                    </Link>
                  </span>
                }
              />
            );
          })}
        </div>
      </Section>

      <Section
        title="Offers"
        description="One offer per pass at a time. Stopping one brings the list price back at once."
      >
        <OfferList offers={offers} planName={planName} now={now} />
      </Section>

      <Section
        title="School pass terms"
        description="A school sets its own price. These are DriveRush's terms around it."
        actions={
          <Button asChild variant="paper">
            <Link to="/console/pricing/terms" preventScrollReset>
              <Icon icon={EditIcon} size={16} />
              Change terms
            </Link>
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            label="Self-enrolment fee"
            value={<Money>{kes(terms.selfEnrolFeeKes)}</Money>}
            note={
              <>
                On every month of a learner the school did not bring;{" "}
                <Money>{kes(terms.selfEnrolCoverKes)}</Money> of it left with
                the school for Paystack.
              </>
            }
          />
          <StatTile
            label="A new school's deal"
            value={`${terms.defaultPercent}%`}
            note={`The percentage of each pass DriveRush keeps, for ${terms.dealMonths} months.`}
          />
          <StatTile
            label="Lowest school price"
            value={<Money>{kes(terms.minSchoolPriceKes)}</Money>}
            note="The least any school may charge for its pass."
          />
        </div>
      </Section>

      <Section
        title="Audit trail"
        description="Every price change, offer, free time and free pass, by whom."
      >
        <AuditList audit={audit} />
      </Section>
      <Outlet />
    </>
  );
}

function OfferList({
  offers,
  planName,
  now,
}: {
  offers: PriceOffer[];
  planName: Map<string, string>;
  now: number;
}) {
  if (offers.length === 0) {
    return (
      <p className="m-0 rounded-2xl border border-line bg-surface px-5 py-4 text-[14.5px] text-ink-3">
        No offers yet. Everyone pays the list price.
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-2xl border border-line bg-surface p-0">
      {offers.map((o) => {
        const state = offerState(o, now);
        return (
          <li
            key={o.id}
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="flex items-center gap-2 font-semibold text-ink">
                {o.label}
                <Badge
                  variant={
                    state === "live"
                      ? "green"
                      : state === "scheduled"
                        ? "amber"
                        : "outline"
                  }
                >
                  {state}
                </Badge>
              </span>
              <span className="text-[13.5px] text-ink-3">
                <Money>{kes(o.price_kes)}</Money> for{" "}
                {planName.get(o.plan_id) ?? "a pass"}, from {when(o.starts_at)}
                {o.stopped_at
                  ? `, stopped ${when(o.stopped_at)}`
                  : o.ends_at
                    ? ` to ${when(o.ends_at)}`
                    : ", until stopped"}
              </span>
            </div>
            {state === "live" || state === "scheduled" ? (
              <Button asChild variant="paper" size="sm">
                <Link
                  to={`/console/pricing/offer/${o.id}/stop`}
                  preventScrollReset
                >
                  Stop
                </Link>
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

const ACTION_SAID: Record<string, string> = {
  plan_price_set: "Price changed",
  school_pass_terms_set: "School pass terms changed",
  price_offer_created: "Offer made",
  price_offer_stopped: "Offer stopped",
  time_granted: "Free time given",
  free_pass_sent: "Free pass sent",
  free_pass_resent: "Free pass sent again",
  free_pass_withdrawn: "Free pass withdrawn",
  free_pass_accepted: "Free pass started",
  settled_while_running: "A payment queued behind a running pass",
};

function AuditList({ audit }: { audit: PlatformAuditEvent[] }) {
  if (audit.length === 0) {
    return (
      <p className="m-0 rounded-2xl border border-line bg-surface px-5 py-4 text-[14.5px] text-ink-3">
        Nothing changed yet.
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-2xl border border-line bg-surface p-0">
      {audit.map((e) => (
        <li key={e.id} className="flex flex-col gap-0.5 px-5 py-3">
          <span className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold text-ink">
              {ACTION_SAID[e.action] ?? e.action}
            </span>
            <span className="text-[13px] text-ink-3 tabular-nums">
              {when(e.occurred_at)}
            </span>
          </span>
          <span className="text-[13.5px] break-words text-ink-3">
            {auditLine(e)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function auditLine(e: PlatformAuditEvent): string {
  const d = e.detail;
  switch (e.action) {
    case "plan_price_set":
      return `${String(d.plan)}: KES ${String(d.from)} to KES ${String(d.to)}`;
    case "price_offer_created":
      return `${String(d.plan)} at KES ${String(d.price_kes)} (list KES ${String(d.list_price_kes)})`;
    case "time_granted":
      return `${String(d.months)} months and ${String(d.days)} days: ${String(d.note)}`;
    case "free_pass_sent":
      return `${String(d.months)} months: ${String(d.note)}`;
    case "free_pass_accepted":
      return `${String(d.months)} months, by learner ${String(e.subject_user_id)}`;
    default:
      return e.subject_user_id ? `Learner ${e.subject_user_id}` : "";
  }
}
