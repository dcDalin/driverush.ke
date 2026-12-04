/**
 * The school's passes (owner, 2026-11-26): the code its learners pay
 * through and the link to hand out, the price the owner sets (at least
 * DriveRush's share plus a little, no ceiling; the share is the school's
 * deal, owner 2026-12-03, with a link to its agreement and a warning when a
 * new deal left the price below its minimum), the bank its share goes to
 * (the owner sends it, DriveRush checks it), and what the school earned.
 * Paystack pays the school's share to its bank itself, two working days after
 * each payment, less Paystack's fee, so there is no balance to withdraw.
 *
 * The page shows and links; the price and the bank are changed in their own
 * modal routes (`passes/price`, `passes/bank`).
 */
import * as React from "react";
import { Await, Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { Icon } from "~/components/brand/icon";
import { CheckIcon, CopyIcon, WhatsappIcon } from "~/components/brand/icons";
import { LoadingPanel } from "~/components/brand/traffic-loader";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  type EarningRow,
  earningsTotals,
  type SchoolPassInfo,
} from "~/database/billing/school";
import { schoolPath } from "~/lib/school/nav";
import { SITE } from "~/lib/site";

export function PassPanel({
  schoolId,
  schoolName,
  info,
  canManage,
  paymentsOn,
}: {
  schoolId: string;
  schoolName: string;
  info: SchoolPassInfo | null;
  canManage: boolean;
  paymentsOn: boolean;
}) {
  const ready = Boolean(info?.ready);
  return (
    <section id="passes" className="flex flex-col gap-4">
      {!paymentsOn ? (
        <Alert>
          <AlertBody>
            <AlertTitle>Passes are not on sale yet</AlertTitle>
            <AlertDescription>
              DriveRush opens passes soon. Until then every learner gets the
              first 16 levels free.{" "}
              {ready
                ? "Your code below starts working on the day passes open."
                : "You can add your bank and get your code once they open."}
            </AlertDescription>
          </AlertBody>
        </Alert>
      ) : null}
      {info && ready ? (
        <div className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-6">
          <CodeAndLink
            code={info.code}
            schoolName={schoolName}
            shareable={paymentsOn}
          />
          <p className="m-0 text-[14px] text-ink-2">
            Learners pay {kes(info.price_kes)} for 60 days of the full course.
            You earn{" "}
            <strong className="text-ink">
              {kes(Math.max(0, info.price_kes - info.driverush_share_kes))}
            </strong>{" "}
            from each one, less Paystack's fee; DriveRush keeps{" "}
            {kes(info.driverush_share_kes)}.
          </p>
          {info.price_below_min ? (
            <Alert>
              <AlertBody>
                <AlertTitle>Your price is below your minimum</AlertTitle>
                <AlertDescription>
                  Your deal with DriveRush changed: your lowest price is now{" "}
                  {kes(info.min_price_kes)}. Learners cannot pay through you
                  until {canManage ? "you set" : "your school's owner sets"} a
                  new price.
                </AlertDescription>
              </AlertBody>
            </Alert>
          ) : null}
          {canManage ? (
            <Button asChild size="sm" variant="paper" className="self-start">
              <Link
                to={schoolPath(schoolId, "passes/price")}
                preventScrollReset
              >
                Change price
              </Link>
            </Button>
          ) : null}
        </div>
      ) : !canManage ? (
        <p className="m-0 rounded-3xl border border-line bg-surface p-5 text-[14px] text-ink-2 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-6">
          {schoolName} does not take payments yet. Your school's owner adds the
          school's bank, then learners can pay through you.
        </p>
      ) : null}
      {canManage ? (
        <BankCard schoolId={schoolId} info={info} paymentsOn={paymentsOn} />
      ) : null}
    </section>
  );
}

function BankCard({
  schoolId,
  info,
  paymentsOn,
}: {
  schoolId: string;
  info: SchoolPassInfo | null;
  paymentsOn: boolean;
}) {
  const live = info?.ready ? info.bank_label : null;
  const waiting = info?.pending_bank_label ?? null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Your bank
          {live ? <Badge variant="green">getting paid</Badge> : null}
          {waiting ? (
            <Badge variant="amber">DriveRush is checking</Badge>
          ) : null}
        </CardTitle>
        <CardDescription>
          Paystack pays your share of every pass here, two working days after
          each payment. The details stay with Paystack; we keep only the bank
          and the last four digits.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {live ? (
          <p className="m-0 text-[14px]">
            Paid to <strong>{live}</strong>
            {info?.account_name ? ` (${info.account_name})` : ""}.
          </p>
        ) : null}
        {waiting ? (
          <p className="m-0 text-[14px] text-ink-2">
            You sent <strong>{waiting}</strong>
            {info?.pending_account_name
              ? ` (${info.pending_account_name})`
              : ""}
            . DriveRush calls you to check it against your bank letter, then it
            goes live.{live ? ` Until then, ${live} keeps being paid.` : ""}
          </p>
        ) : null}
        {info?.review_note && !waiting ? (
          <Alert>
            <AlertBody>
              <AlertTitle>
                DriveRush could not approve your last bank
              </AlertTitle>
              <AlertDescription>{info.review_note}</AlertDescription>
            </AlertBody>
          </Alert>
        ) : null}
        {paymentsOn && !waiting ? (
          <Button
            asChild
            variant={live ? "paper" : "rush"}
            size={live ? "sm" : "default"}
            className="self-start"
          >
            <Link to={schoolPath(schoolId, "passes/bank")} preventScrollReset>
              {live ? "Change bank" : "Add your bank"}
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function CodeAndLink({
  code,
  schoolName,
  shareable,
}: {
  code: string;
  schoolName: string;
  shareable: boolean;
}) {
  const link = `${SITE.url}/pass?code=${code}`;
  const [copied, setCopied] = React.useState(false);
  const say = `Get the DriveRush Model Town Board course through ${schoolName}: ${link}`;
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-[13px] font-semibold text-ink-2">
        Your code{" "}
        <Badge variant="ink" className="ml-1 font-mono tracking-widest">
          {code}
        </Badge>
      </p>
      <p className="m-0 font-mono text-[13px] break-all text-ink-2">{link}</p>
      {shareable ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="paper"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              } catch {
                // No clipboard (an old browser): the link is on screen to copy.
              }
            }}
          >
            <Icon icon={copied ? CheckIcon : CopyIcon} size={16} />
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button asChild size="sm" variant="paper">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(say)}`}
              target="_blank"
              rel="noreferrer"
            >
              <Icon icon={WhatsappIcon} size={16} />
              Share on WhatsApp
            </a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const daySaid = (iso: string) =>
  new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));

/**
 * Earnings as the frame streams them (`loadSchool`): the rest of the page
 * draws first, then this. Before a bank is live there is rarely anything to
 * show, so nothing holds the place.
 */
export function StreamedEarnings({
  rows,
  ready,
  staff = false,
}: {
  rows: Promise<EarningRow[]>;
  ready: boolean;
  /** Staff read it in the console: it speaks of the school, not "you". */
  staff?: boolean;
}) {
  const waiting = ready ? (
    <section className="flex flex-col gap-4">
      <h2 className="m-0 font-display text-[19px] font-semibold tracking-tight">
        Earnings
      </h2>
      <LoadingPanel label="Reading earnings" size="sm" />
    </section>
  ) : null;
  return (
    <React.Suspense fallback={waiting}>
      <Await
        resolve={rows}
        errorElement={
          <section className="flex flex-col gap-2">
            <h2 className="m-0 font-display text-[19px] font-semibold tracking-tight">
              Earnings
            </h2>
            <p className="m-0 text-[14px] text-ink-3">
              {staff ? "The" : "Your"} earnings did not load. Reload the page to
              try again.
            </p>
          </section>
        }
      >
        {(loaded) => (
          <EarningsPanel rows={loaded} ready={ready} staff={staff} />
        )}
      </Await>
    </React.Suspense>
  );
}

export function EarningsPanel({
  rows,
  ready,
  staff = false,
}: {
  rows: EarningRow[];
  ready: boolean;
  staff?: boolean;
}) {
  if (!ready && rows.length === 0) return null;
  const totals = earningsTotals(rows);
  return (
    <section className="flex flex-col gap-4">
      <h2 className="m-0 font-display text-[19px] font-semibold tracking-tight">
        Earnings
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <Total
          label="This month"
          kesEarned={totals.thisMonth.kes}
          learners={totals.thisMonth.learners}
        />
        <Total
          label="Last month"
          kesEarned={totals.lastMonth.kes}
          learners={totals.lastMonth.learners}
        />
      </div>
      <p className="m-0 text-[13px] text-ink-3">
        {staff
          ? "Paystack pays the school's share, less its fee, to its bank two working days after each payment."
          : "Paystack pays your share, less its fee, to your bank two working days after each payment."}
      </p>
      {rows.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-3">
          {staff
            ? "No learner has paid through the school yet."
            : "No learner has paid through you yet. Share your link with this week's class."}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]">
          {rows.slice(0, 50).map((r) => (
            <li
              key={r.payment_id}
              className="flex items-center gap-3 px-5 py-3.5 text-[14px]"
            >
              {/* The email gets the width; the day and branch go under it. */}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">
                  {r.learner_email ?? "Deleted account"}
                </span>
                <span className="text-[13px] text-ink-3">
                  {daySaid(r.paid_at)}
                  {r.branch_name ? ` · ${r.branch_name}` : ""}
                </span>
              </span>
              {r.status === "refunded" ? (
                <Badge variant="amber">Refunded</Badge>
              ) : (
                <span
                  className="shrink-0 text-right font-semibold"
                  title={`Paid ${kes(r.price_kes)}: DriveRush ${kes(r.driverush_share_kes)}, Paystack ${kes(r.fee_kes)}`}
                >
                  {kes(r.net_kes)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Total({
  label,
  kesEarned,
  learners,
}: {
  label: string;
  kesEarned: number;
  learners: number;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
      <span className="text-[13px] text-ink-3">{label}</span>
      <span className="font-display text-[22px] leading-tight font-semibold tracking-tight tabular-nums sm:text-[26px]">
        {kes(kesEarned)}
      </span>
      <span className="text-[13px] text-ink-3">
        {learners} {learners === 1 ? "learner" : "learners"}
      </span>
    </div>
  );
}
