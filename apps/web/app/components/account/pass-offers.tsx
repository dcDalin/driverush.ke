/**
 * The ways to pay on /pass, each one form posting to the page's action: a
 * learner's own pass (a month or three, owner 2026-12-06), and a pass through
 * a school (one that invited them, one they are enrolled with, or the one they
 * found). Paying sends them to Paystack's page. While a pass runs on that
 * progress the card says when they can renew instead (one at a time).
 *
 * Each is a card in the clean look (owner, 2026-12-03): its name, the price
 * large, what it is, and one pill. Only the `lead` offer's pill is rush, so
 * the page keeps one main action.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/ui/card";
import { ControlSize } from "@workspace/ui/components/ui/control-size";
import {
  SearchableSelectField,
  ServerFormProvider,
} from "@workspace/ui/components/ui/forms/server";
import { Money } from "@workspace/ui/components/ui/money";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Link } from "react-router";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import { OfferCountdown } from "~/components/pass/offer-countdown";
import type { OwnPassPrice } from "~/database/billing/checkout";
import { adEvent } from "~/lib/ad-pixels";
import { analytics } from "~/lib/analytics";
import { signInHref } from "~/lib/auth/hrefs";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { useServerForm } from "~/lib/forms/use-server-form";
import { passLength, passLengthTitle } from "~/lib/pass/months";
import { offerBadge } from "~/lib/pass/prices";
import { BuyPassSchema } from "~/schemas/billing";

/** "KES 1,000", or "KES 1,947.50" when there are cents (earnings net of
 * Paystack's fee), never "KES 1,947.5". */
export const kes = (n: number) =>
  `KES ${n.toLocaleString("en-KE", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Branch = { id: string; name: string; town?: string | null };

export function PayForm({
  formKey,
  values,
  label,
  branches,
  lead,
  valueKes,
}: {
  formKey: string;
  values:
    | { plan: "learner_pass" | "learner_pass_3m"; level?: string }
    | {
        plan: "school_pass";
        linkId: string;
        schoolCode: string;
        branchId: string;
        level?: string;
      };
  label: React.ReactNode;
  /**
   * A school with more than one branch: the learner may pick theirs,
   * searched by name or town (owner, 2026-12-05: optional; left empty they
   * start at the school's first branch, and the school sees they did not
   * pick).
   */
  branches?: Branch[];
  /** The page's main offer: its pill is rush. */
  lead?: boolean;
  /** The amount this button asks, in shillings: for analytics. */
  valueKes: number;
}) {
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: BuyPassSchema,
    key: formKey,
    defaultValues: { intent: "buy" as const, level: "", ...values },
  });
  return (
    <ServerFormProvider methods={methods}>
      {/* The pay button is xl: the branch picker is as tall. */}
      <ControlSize size="xl">
        <fetcher.Form
          ref={formRef}
          method="post"
          onSubmit={(event) => {
            // The ads' checkout start (owner, 2026-12-06; only after Allow).
            adEvent("InitiateCheckout", { contentName: values.plan });
            analytics.checkoutStarted({ plan: values.plan, value: valueKes });
            return methods.handleSubmit(event);
          }}
          noValidate
          className="flex flex-col gap-4"
        >
          <HoneypotInputs />
          {branches && branches.length > 1 && (
            <SearchableSelectField
              name="branchId"
              label="Your branch (optional)"
              placeholder="Not sure yet"
              searchPlaceholder="Branch or town"
              notFoundPlaceholder="No branch by that name or town."
              clearLabel="Not sure yet"
              description="Not sure? Leave it. The school sees you did not pick and puts you in the right branch."
              disabled={busy}
              options={branches.map((b) => ({
                label: b.name,
                value: b.id,
                description: b.town ?? undefined,
              }))}
            />
          )}
          <Button
            type="submit"
            variant={lead ? "rush" : "paper"}
            size="xl"
            isLoading={busy}
          >
            {label}
          </Button>
        </fetcher.Form>
      </ControlSize>
    </ServerFormProvider>
  );
}

/** An offer's card, shared with its skeleton. */
const OFFER_CARD =
  "gap-5 rounded-3xl pb-6 shadow-[0_3px_0_0_var(--color-paper-lip)]";

/** One offer: its name, the price large, what it is, then its form. */
function OfferCard({
  title,
  price,
  listPrice,
  badge,
  endsAt,
  terms,
  more,
  breakdown,
  featured,
  children,
}: {
  title: string;
  price: number;
  /** The list price, struck out beside an offer's price. */
  listPrice?: number;
  /** The offer's name and how long it lasts ("Launch month · 3 days left"). */
  badge?: string;
  /** When the offer in the badge ends: a live countdown beside it. */
  endsAt?: string;
  /** The line under the price: "Once, for a month. No subscription." */
  terms: string;
  /** What paying means, in a quieter line. */
  more?: string;
  /** How the price is made up, under it (a self-enrolment fee). */
  breakdown?: React.ReactNode;
  /** The school the learner came to pay: a rush edge. */
  featured?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card
      className={cn(
        OFFER_CARD,
        featured && "border-rush/70 ring-4 ring-rush/10",
      )}
    >
      <CardHeader className="gap-2 px-6 pt-6">
        <CardTitle className="text-[19px] font-bold">{title}</CardTitle>
        {badge ? (
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant="rush">{badge}</Badge>
            {endsAt ? <OfferCountdown endsAt={endsAt} tone="soft" /> : null}
          </span>
        ) : null}
        <p className="m-0 flex items-baseline gap-3 font-display text-[34px] leading-none font-bold tracking-tight text-ink tabular-nums">
          <Money>{kes(price)}</Money>
          {listPrice && listPrice > price ? (
            <s className="text-[20px] font-semibold text-ink-3">
              <span className="sr-only">was </span>
              <Money>{kes(listPrice)}</Money>
            </s>
          ) : null}
        </p>
        <CardDescription className="text-[15px] leading-relaxed text-ink-2">
          {terms}
        </CardDescription>
        {breakdown}
        {more ? (
          <p className="m-0 text-[14px] leading-relaxed text-pretty text-ink-3">
            {more}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="px-6">{children}</CardContent>
    </Card>
  );
}

/**
 * An offer's place while the learner's part of /pass is read (owner,
 * 2026-12-05): the same card, its title, the price large and the terms,
 * then the pay button (their own passes).
 */
export function OfferCardSkeleton() {
  return (
    <Card aria-hidden className={OFFER_CARD}>
      <CardHeader className="gap-2 px-6 pt-6">
        {/* The title (19px), the price (34px), the terms (15px, relaxed). */}
        <span className="flex h-[28.5px] items-center">
          <Skeleton className="h-4 w-36 rounded-full bg-line" />
        </span>
        <Skeleton className="h-[34px] w-36 rounded-xl bg-line" />
        <span className="flex h-[24.38px] items-center">
          <Skeleton className="h-3 w-52 max-w-full rounded-full bg-line" />
        </span>
      </CardHeader>
      <CardContent className="px-6">
        <Skeleton className="h-14 w-full rounded-full bg-line" />
      </CardContent>
    </Card>
  );
}

/**
 * One of the learner's own passes: a month, or three. `runsTo`: their own
 * pass still runs, so the card says when they can renew and has no button
 * (owner, 2026-12-06: one pass at a time).
 */
export function OwnPass({
  pass,
  level,
  runsTo,
  lead,
  now,
}: {
  pass: OwnPassPrice;
  level?: string;
  runsTo?: string;
  lead?: boolean;
  now: number;
}) {
  const badge = offerBadge(pass, now);
  const endsAt = badge ? (pass.offer_ends_at ?? undefined) : undefined;
  return (
    <OfferCard
      title={
        pass.months === 1
          ? "On your own"
          : `On your own, ${passLengthTitle(pass.months)}`
      }
      price={pass.price_kes}
      listPrice={pass.list_price_kes}
      // With a live countdown beside it, the badge is just the offer's name.
      badge={endsAt ? (pass.offer_label ?? badge) : badge}
      endsAt={endsAt}
      terms={`Once, for ${passLength(pass.months)}. No subscription.`}
    >
      {runsTo ? (
        <p className="m-0 rounded-2xl border border-line bg-surface px-4 py-3 text-[14.5px] leading-relaxed text-ink-2">
          Your own pass runs to {runsTo}. You can renew from that day.
        </p>
      ) : (
        <PayForm
          formKey={`buy-own:${pass.code}`}
          label={
            <>
              Pay <Money>{kes(pass.price_kes)}</Money>
            </>
          }
          values={{ plan: pass.code, level }}
          valueKes={pass.price_kes}
          lead={lead}
        />
      )}
    </OfferCard>
  );
}

export function SchoolPass({
  schoolName,
  code,
  price,
  linkId,
  branchId,
  branchName,
  branches,
  level,
  runsTo,
  featured,
  lead,
  selfEnrolFee = 0,
}: {
  schoolName: string;
  code: string;
  price: number;
  /**
   * The self-enrolment fee on top of the school's price (owner, 2026-12-05):
   * the school did not add them, or has not enrolled them since.
   */
  selfEnrolFee?: number;
  /** The learner's invite or enrolment with this school. */
  linkId?: string;
  branchId?: string;
  branchName?: string;
  branches?: Branch[];
  level?: string;
  /** Their pass with this school still runs: they renew once it ends. */
  runsTo?: string;
  /** The school the learner came to pay (its invite). */
  featured?: boolean;
  lead?: boolean;
}) {
  const total = price + selfEnrolFee;
  return (
    <OfferCard
      title={runsTo ? `Renew ${schoolName}` : `Through ${schoolName}`}
      price={total}
      featured={featured}
      breakdown={
        selfEnrolFee > 0 ? (
          <SelfEnrolNote
            schoolName={schoolName}
            price={price}
            fee={selfEnrolFee}
          />
        ) : undefined
      }
      terms={`Once, for a month${branchName ? `, at ${branchName}` : ""}. No subscription.`}
      more={
        runsTo
          ? "Same progress, same school."
          : `Paying joins you to ${schoolName} and the board wears their cars. ${schoolName} sees your board progress on this pass, your practice time, your road signs and your NTSA test date.`
      }
    >
      {runsTo ? (
        <p className="m-0 rounded-2xl border border-line bg-surface px-4 py-3 text-[14.5px] leading-relaxed text-ink-2">
          Your {schoolName} pass runs to {runsTo}. You can renew from that day.
        </p>
      ) : (
        <PayForm
          formKey={`buy-school:${linkId ?? code}:${branchId ?? ""}`}
          label={
            <>
              Pay <Money>{kes(total)}</Money>
            </>
          }
          branches={branchId ? undefined : branches}
          valueKes={total}
          lead={lead}
          values={{
            plan: "school_pass",
            linkId: linkId ?? "",
            schoolCode: linkId ? "" : code,
            // Empty unless they pick: one branch, or none picked, is the
            // school's first (the school sees it was not their pick).
            branchId: branchId ?? "",
            level,
          }}
        />
      )}
    </OfferCard>
  );
}

/**
 * Why a school pass costs more than the school's price: the learner joined
 * by themselves, so DriveRush adds its self-enrolment fee (owner,
 * 2026-12-05), and how to stop paying it.
 */
export function SelfEnrolNote({
  schoolName,
  price,
  fee,
}: {
  schoolName: string;
  price: number;
  fee: number;
}) {
  return (
    <div className="mt-1 flex flex-col gap-2 rounded-2xl border border-warning-line bg-warning-soft px-4 py-3 text-[14px] leading-relaxed text-warning-strong">
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 tabular-nums">
        <dt>{schoolName}&apos;s price</dt>
        <dd className="m-0 text-right">
          <Money>{kes(price)}</Money>
        </dd>
        <dt>Self-enrolment fee</dt>
        <dd className="m-0 text-right">
          <Money>{kes(fee)}</Money>
        </dd>
        <dt className="font-semibold">You pay</dt>
        <dd className="m-0 text-right font-semibold">
          <Money>{kes(price + fee)}</Money>
        </dd>
      </dl>
      <p className="m-0 text-pretty">
        Joining {schoolName} by yourself adds a <Money>{kes(fee)}</Money>{" "}
        DriveRush fee to every month. Ask {schoolName} to add you on DriveRush
        (your email) and you pay only <Money>{kes(price)}</Money>.
      </p>
    </div>
  );
}

/**
 * What a pass opens, as a short list under the page's headline: the board
 * first, because it is what a pass is bought for (owner, 2026-12-03).
 */
export function PassIncludes() {
  const items = [
    `All ${COURSE_LEVELS.length} levels of the Model Town Board`,
    "Every mock test",
    "Every theory lesson",
    "A month at a time, paid by M-Pesa or card. No subscription.",
  ];
  return (
    <ul className="m-0 grid list-none gap-2.5 rounded-3xl border border-line bg-surface p-6 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-start gap-2.5 text-[15.5px] leading-snug text-ink"
        >
          <Icon
            icon={CheckIcon}
            size={16}
            className="mt-0.5 shrink-0 text-success-strong"
          />
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * A guest's view of their own pass: the price, the same card, and one
 * button that signs them in (Google first). Once signed in the page reads
 * again and the button pays.
 */
export function OwnPassPreview({
  pass,
  lead,
  now,
}: {
  pass: OwnPassPrice;
  lead?: boolean;
  now: number;
}) {
  const badge = offerBadge(pass, now);
  const endsAt = badge ? (pass.offer_ends_at ?? undefined) : undefined;
  return (
    <OfferCard
      title={
        pass.months === 1
          ? "On your own"
          : `On your own, ${passLengthTitle(pass.months)}`
      }
      price={pass.price_kes}
      listPrice={pass.list_price_kes}
      badge={endsAt ? (pass.offer_label ?? badge) : badge}
      endsAt={endsAt}
      terms={`Once, for ${passLength(pass.months)}. No subscription.`}
      more={
        lead
          ? "Sign in first: the pass is kept on your account, on every phone you use, and your progress so far comes with you."
          : undefined
      }
    >
      <Button
        asChild
        variant={lead ? "rush" : "paper"}
        size="xl"
        className="w-full"
      >
        <Link to={signInHref("/pass")}>
          Sign in to pay <Money>{kes(pass.price_kes)}</Money>
        </Link>
      </Button>
    </OfferCard>
  );
}
