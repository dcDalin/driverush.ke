/**
 * The school's passes (owner, 2026-11-26): the code its learners pay
 * through and the link to hand out, the price the owner sets (at least the
 * lowest price every school shares, no ceiling; DriveRush keeps the school's
 * deal, a percentage of the price, owner 2026-12-06, with a link to its
 * agreement and a warning when a raised floor left the price below it), the
 * bank its share goes to
 * (the owner sends it, DriveRush checks it), and what the school earned.
 * Paystack pays the school's share to its bank itself, two working days after
 * each payment, less Paystack's fee, so there is no balance to withdraw.
 *
 * The page shows and links; the price and the bank are changed in their own
 * modal routes (`passes/price`, `passes/bank`). How often the bank may
 * change is the database's (owner, 2026-12-19: a live bank stays 30 days,
 * 3 sends in 30 days, DriveRush may allow an early change): when it would
 * refuse a new bank, the card says why and until when, and the buttons that
 * send one wait.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  CopyIcon,
  WhatsappIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/ui/card";
import { FitNumber } from "@workspace/ui/components/ui/fit-number";
import { Money } from "@workspace/ui/components/ui/money";
import { SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Await, Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { PayoutTiming } from "~/components/ledger/payout-timing";
import { type Earnings, type SchoolPassInfo } from "~/database/billing/school";
import { kenyaDates } from "~/lib/kenya-dates";
import {
  BANK_RULES,
  bankHold,
  daySaidAt,
  sendsLeftSaid,
} from "~/lib/payments/bank-rules";
import { allowedSaid, type BankRules } from "~/lib/school/bank";
import { schoolPath } from "~/lib/school/nav";
import { SITE } from "~/lib/site";

export function PassPanel({
  schoolId,
  schoolName,
  info,
  canManage,
  bankRules = null,
}: {
  schoolId: string;
  schoolName: string;
  info: SchoolPassInfo | null;
  canManage: boolean;
  /** When the bank may change (the school's own dashboard; null for staff). */
  bankRules?: BankRules | null;
}) {
  const ready = Boolean(info?.ready);
  // DriveRush's share: the deal's cut and, with live classes, their part
  // (owner, 2026-12-18), each rounded down as the checkout fixes them.
  const keeps = (info?.driverush_share_kes ?? 0) + (info?.live_share_kes ?? 0);
  const keepsPercent =
    (info?.driverush_percent ?? 0) + (info?.live_percent ?? 0);
  return (
    <section id="passes" className="flex flex-col gap-4">
      {info && ready ? (
        <div className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-6">
          <CodeAndLink code={info.code} schoolName={schoolName} />
          <p className="m-0 text-[14px] text-ink-2">
            Learners pay <Money>{kes(info.price_kes)}</Money> for a month of the
            full course. You earn{" "}
            <strong className="text-ink">
              <Money>{kes(Math.max(0, info.price_kes - keeps))}</Money>
            </strong>{" "}
            from each one, less Paystack's fee; DriveRush keeps{" "}
            <Money>{kes(keeps)}</Money> ({keepsPercent}%
            {info.live_percent ? (
              <>
                , <Money>{kes(info.live_share_kes ?? 0)}</Money> of it for live
                classes
              </>
            ) : null}
            ).
          </p>
          {info.price_below_min ? (
            <Alert>
              <AlertBody>
                <AlertTitle>Your price is below your minimum</AlertTitle>
                <AlertDescription>
                  DriveRush raised the lowest price a school may set: it is now{" "}
                  <Money>{kes(info.min_price_kes)}</Money>. Learners cannot pay
                  through you until{" "}
                  {canManage ? "you set" : "your school's owner sets"} a new
                  price.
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
        <BankCard schoolId={schoolId} info={info} rules={bankRules} />
      ) : (
        <BankHoldNote rules={bankRules} />
      )}
    </section>
  );
}

/**
 * An admin's view of the bank rules (owner, 2026-12-19): read only, the
 * owner sends the bank. Nothing while a new bank could be sent.
 */
function BankHoldNote({ rules }: { rules: BankRules | null }) {
  if (!bankHold(rules)) return null;
  const when = rules?.next_send_at
    ? ` from ${daySaidAt(rules.next_send_at)}`
    : " later";
  return (
    <Alert>
      <AlertBody>
        <AlertTitle>Your school's bank can change{when}</AlertTitle>
        <AlertDescription>
          A bank stays at least {BANK_RULES.keepDays} days once it is live, and
          at most {BANK_RULES.maxSends} are sent in {BANK_RULES.windowDays}{" "}
          days: DriveRush and Paystack check each one before money goes to it.
          Your school's owner sends the bank.
        </AlertDescription>
      </AlertBody>
    </Alert>
  );
}

function BankCard({
  schoolId,
  info,
  rules,
}: {
  schoolId: string;
  info: SchoolPassInfo | null;
  rules: BankRules | null;
}) {
  const live = info?.ready ? info.bank_label : null;
  const waiting = info?.pending_bank_label ?? null;
  // Why a new bank would be refused now, and until when (null: it would not).
  const hold = bankHold(rules);
  const allowed = hold ? null : allowedSaid(rules);
  const sendsLeft = hold ? null : sendsLeftSaid(rules);
  const sendLabel = waiting
    ? "Send a different bank"
    : live
      ? "Change bank"
      : "Add your bank";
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
        {hold ? (
          <Alert>
            <AlertBody>
              <AlertTitle>{hold.title}</AlertTitle>
              <AlertDescription>{hold.body}</AlertDescription>
            </AlertBody>
          </Alert>
        ) : null}
        {allowed ? (
          <p className="m-0 text-[14px] text-ink-2">{allowed}</p>
        ) : null}
        {waiting ? (
          <div className="flex flex-wrap gap-2">
            <SendBankButton
              schoolId={schoolId}
              label={sendLabel}
              held={Boolean(hold)}
              variant="paper"
              size="sm"
            />
            <Button asChild variant="paper" size="sm">
              <Link
                to={schoolPath(schoolId, "passes/bank/withdraw")}
                preventScrollReset
              >
                Withdraw it
              </Link>
            </Button>
          </div>
        ) : (
          <SendBankButton
            schoolId={schoolId}
            label={sendLabel}
            held={Boolean(hold)}
            variant={live ? "paper" : "rush"}
            size={live ? "sm" : "default"}
          />
        )}
        {sendsLeft ? (
          <p className="m-0 text-[13px] text-ink-3">{sendsLeft}.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * The button that opens the bank form, or the same words on a disabled
 * button while the database would refuse a new bank (the card says why).
 */
function SendBankButton({
  schoolId,
  label,
  held,
  variant,
  size,
}: {
  schoolId: string;
  label: string;
  held: boolean;
  variant: "paper" | "rush";
  size: "sm" | "default";
}) {
  if (held) {
    return (
      <Button
        type="button"
        variant={variant}
        size={size}
        className="self-start"
        disabled
      >
        {label}
      </Button>
    );
  }
  return (
    <Button asChild variant={variant} size={size} className="self-start">
      <Link to={schoolPath(schoolId, "passes/bank")} preventScrollReset>
        {label}
      </Link>
    </Button>
  );
}

function CodeAndLink({
  code,
  schoolName,
}: {
  code: string;
  schoolName: string;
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
    </div>
  );
}

const daySaid = (iso: string) =>
  kenyaDates({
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
  expected = 5,
}: {
  rows: Promise<Earnings>;
  ready: boolean;
  /** Staff read it in the console: it speaks of the school, not "you". */
  staff?: boolean;
  /**
   * How many payments to hold while they stream: the learners who paid,
   * from the frame (at most 50, as the list shows).
   */
  expected?: number;
}) {
  return (
    <React.Suspense
      fallback={
        ready ? (
          <EarningsSkeleton rows={Math.min(50, expected)} staff={staff} />
        ) : null
      }
    >
      <Await
        resolve={rows}
        errorElement={
          <section className="flex flex-col gap-2">
            <h2 className={EARNINGS_HEADING}>Earnings</h2>
            <p className="m-0 text-[14px] text-ink-3">
              {staff ? "The" : "Your"} earnings did not load. Reload the page to
              try again.
            </p>
          </section>
        }
      >
        {(loaded) => (
          <EarningsPanel earnings={loaded} ready={ready} staff={staff} />
        )}
      </Await>
    </React.Suspense>
  );
}

const EARNINGS_HEADING =
  "m-0 font-display text-[19px] font-semibold tracking-tight";
const TOTAL_CARD =
  "flex flex-col gap-1.5 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5";
const TOTAL_VALUE =
  "font-display leading-tight font-semibold tracking-tight tabular-nums [--fit-max:22px] sm:[--fit-max:26px]";
const EARNINGS_LIST =
  "flex flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]";
const PAYS_LINE = (staff: boolean) =>
  staff
    ? "Paystack keeps its fee (on each pass below) from the school's share and pays the rest to its bank two working days after each payment."
    : "Paystack keeps its fee (on each pass below) from your share and pays the rest to your bank two working days after each payment.";
const NOBODY_PAID = (staff: boolean) =>
  staff
    ? "No learner has paid through the school yet."
    : "No learner has paid through you yet. Share your link with this week's class.";

/** Typical text, unseen, so a waiting line wraps as the real one will. */
const bar = (text: string) => (
  <span
    className={cn(
      "dr-skeleton rounded-full bg-line box-decoration-clone text-transparent",
      text.startsWith("KES") && "font-money",
    )}
  >
    {text}
  </span>
);

/**
 * Earnings before they are read (owner, 2026-12-05): the heading, the two
 * months' cards, the line about Paystack and as many payments as expected,
 * each figure a bar, so the page does not change shape when they land.
 */
function EarningsSkeleton({ rows, staff }: { rows: number; staff: boolean }) {
  return (
    <SkeletonGroup label="Reading earnings" className="flex flex-col gap-4">
      <h2 className={EARNINGS_HEADING}>Earnings</h2>
      <div aria-hidden className="grid grid-cols-2 gap-3">
        {["This month", "Last month"].map((label) => (
          <div key={label} className={TOTAL_CARD}>
            <span className="text-[13px] text-ink-3">{label}</span>
            <FitNumber className={TOTAL_VALUE}>{bar("KES 0,000")}</FitNumber>
            <span className="text-[13px] text-ink-3">{bar("0 learners")}</span>
          </div>
        ))}
      </div>
      {/* When the figures change (owner, 2026-12-15): payouts are not
          live, so a school never reads a delay as money kept from it. */}
      {staff ? (
        <p className="m-0 text-[13px] text-ink-3">{PAYS_LINE(staff)}</p>
      ) : (
        <PayoutTiming />
      )}
      {rows === 0 ? (
        <p aria-hidden className="m-0 text-[14px] text-ink-3">
          {NOBODY_PAID(staff)}
        </p>
      ) : (
        <ul aria-hidden className={EARNINGS_LIST}>
          {Array.from({ length: rows }, (_, i) => (
            <li
              key={i}
              className="flex items-center gap-3 px-5 py-3.5 text-[14px]"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">
                  {bar("learner.name@gmail.com")}
                </span>
                <span className="text-[13px] text-ink-3">
                  {bar("2 Dec · Nairobi CBD")}
                </span>
              </span>
              <span className="shrink-0 text-right font-semibold">
                {bar("KES 389")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SkeletonGroup>
  );
}

export function EarningsPanel({
  earnings: { rows, totals },
  ready,
  staff = false,
}: {
  earnings: Earnings;
  ready: boolean;
  staff?: boolean;
}) {
  if (!ready && rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <h2 className={EARNINGS_HEADING}>Earnings</h2>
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
      {staff ? (
        <p className="m-0 text-[13px] text-ink-3">{PAYS_LINE(staff)}</p>
      ) : (
        <PayoutTiming />
      )}
      {rows.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-3">{NOBODY_PAID(staff)}</p>
      ) : (
        <ul className={EARNINGS_LIST}>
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
                  {/* Every shilling of the pass, in sight (owner,
                      2026-12-15): what the learner paid, DriveRush's share
                      and Paystack's fee, so the figure on the right is
                      what reaches the bank. */}
                  {r.status === "refunded" ? (
                    ""
                  ) : (
                    <>
                      {" "}
                      · paid <Money>{kes(r.price_kes)}</Money>, DriveRush{" "}
                      <Money>{kes(r.driverush_share_kes)}</Money>, Paystack fee{" "}
                      <Money>{kes(Number(r.fee_kes))}</Money>
                    </>
                  )}
                  {/* Joined by themselves (owner, 2026-12-05): they also
                      paid DriveRush a fee, never taken from the school. */}
                  {r.self_enrol_fee_kes > 0 ? (
                    <>
                      {" "}
                      · joined by themselves, paid DriveRush a{" "}
                      <Money>{kes(r.self_enrol_fee_kes)}</Money> self-enrolment
                      fee on top
                    </>
                  ) : (
                    ""
                  )}
                </span>
              </span>
              {r.status === "refunded" ? (
                <Badge variant="amber">Refunded</Badge>
              ) : (
                <span className="flex shrink-0 flex-col text-right">
                  <span className="font-semibold">
                    <Money>{kes(r.net_kes)}</Money>
                  </span>
                  <span className="text-[12px] text-ink-3">
                    {staff ? "to its bank" : "to your bank"}
                  </span>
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
    <div className={TOTAL_CARD}>
      <span className="text-[13px] text-ink-3">{label}</span>
      <FitNumber className={TOTAL_VALUE}>
        <Money>{kes(kesEarned)}</Money>
      </FitNumber>
      <span className="text-[13px] text-ink-3">
        {learners} {learners === 1 ? "learner" : "learners"}
      </span>
    </div>
  );
}
