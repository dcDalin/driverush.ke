/**
 * One school's payments in the console (owner, 2026-11-26), as a page that
 * shows and links, with each change in its own modal route:
 *
 *   - whether it takes payments, its code and price, and the bank it is paid
 *     to, with "Change code" and "Set the bank yourself";
 *   - how often its bank may change (owner, 2026-12-19): banks sent in 30
 *     days, since when the live one is live, why a new one would be refused
 *     now and "Allow an early bank change", or the change staff allowed;
 *   - a bank its owner sent, waiting: staff call the school, check it against
 *     the bank letter (Paystack cannot check a Kenyan account number), then
 *     approve it or turn it down with a reason the owner reads;
 *   - its deal with DriveRush (owner, 2026-12-03): what DriveRush keeps of
 *     each pass, for how long, whether the owner has read it, every deal
 *     before it, and "Change deal";
 *   - its live classes (owner, 2026-12-18; `SchoolLiveCard`): on, waiting
 *     or paused, the live percentage, this week's hours, switch on or off;
 *   - what it earned.
 */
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
import { Money } from "@workspace/ui/components/ui/money";
import { Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import {
  PaystackBankBadge,
  PaystackSubaccounts,
} from "~/components/console/paystack-bank-state";
import {
  type LiveStatus,
  SchoolLiveCard,
} from "~/components/console/school-live";
import { DealFacts, DealHistory } from "~/components/school/deal";
import { StreamedEarnings } from "~/components/school/pass-panel";
import type { SchoolDeal } from "~/database/billing/deals";
import type {
  Earnings,
  SchoolBankRules,
  SchoolPassInfo,
} from "~/database/billing/school";
import { bankRulesSaid } from "~/lib/console/bank-rules-said";
import {
  useConsoleSchoolPath,
  useConsoleSu,
} from "~/lib/console/use-console-school";
import { kenyaDates } from "~/lib/kenya-dates";
import {
  currentDeal,
  daySaid,
  kesSaid,
  momentSaid,
  percentSaid,
  upcomingDeal,
} from "~/lib/payments/deal";
import { DEAL_PERCENT_DEFAULT, SCHOOL_MIN_PRICE_KES } from "~/schemas/billing";

const WHEN = kenyaDates({
  timeZone: "Africa/Nairobi",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export function SchoolPaymentsBlock({
  schoolId,
  payments,
  deals,
  earnings,
  expectedPayments,
  liveClasses,
  bankRules,
}: {
  schoolId: string;
  payments: SchoolPassInfo | null;
  deals: SchoolDeal[];
  earnings: Promise<Earnings>;
  /** Its live classes (`school_live_status`), or null when unread. */
  liveClasses: LiveStatus | null;
  /** How often its bank may change (`school_bank_rules`), or null unread. */
  bankRules: SchoolBankRules | null;
  /** The learners who paid, so the waiting list holds their rows. */
  expectedPayments: number;
}) {
  const consoleSchoolPath = useConsoleSchoolPath();
  const su = useConsoleSu();
  const to = (page: string) => consoleSchoolPath(schoolId, page);
  const live = Boolean(payments?.ready);
  return (
    <div className="flex flex-col gap-4">
      {payments?.pending_bank_label ? (
        <BankReview schoolId={schoolId} payments={payments} />
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Paying through this school
            {live ? (
              <Badge variant="green">taking payments</Badge>
            ) : (
              <Badge variant="outline">not taking payments</Badge>
            )}
          </CardTitle>
          <CardDescription>
            {live
              ? "Learners pay with the school's code; its share goes to its bank."
              : payments?.pending_bank_label
                ? "Its owner sent a bank: check it above."
                : "Its owner has not sent a bank yet. Its learners can only buy their own pass."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="m-0 grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-[auto_1fr]">
            <dt className="text-ink-3">Code</dt>
            <dd className="m-0 font-mono font-semibold">
              {payments?.code ?? "None yet"}
            </dd>
            <dt className="text-ink-3">Price</dt>
            <dd className="m-0">
              {payments ? <Money>{kes(payments.price_kes)}</Money> : "Not set"}
            </dd>
            <dt className="text-ink-3">Paid to</dt>
            <dd className="m-0">
              {payments?.bank_label
                ? `${payments.bank_label}${payments.account_name ? ` (${payments.account_name})` : ""}`
                : "No bank yet"}
            </dd>
            {payments?.bank_label ? (
              <>
                <dt className="text-ink-3">At Paystack</dt>
                <dd className="m-0">
                  <PaystackBankBadge schoolId={schoolId} which="live" />
                </dd>
              </>
            ) : null}
          </dl>
          {bankRules ? <BankChanges rules={bankRules} to={to} /> : null}
          <section className="flex flex-col gap-2">
            <h3 className="m-0 text-xs font-semibold text-ink-3">
              At Paystack, every subaccount
            </h3>
            <PaystackSubaccounts schoolId={schoolId} />
          </section>
          {/* No empty row (and its gap) when there is nothing to press. */}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {payments ? (
              <Button asChild size="sm" variant="paper">
                <Link to={to("payments/code")} preventScrollReset>
                  Change code
                </Link>
              </Button>
            ) : null}
            {su ? (
              <Button asChild size="sm" variant="paper">
                <Link to={to("payments/bank")} preventScrollReset>
                  {live ? "Change the bank yourself" : "Set the bank yourself"}
                </Link>
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>
      <DealCard schoolId={schoolId} payments={payments} deals={deals} />
      <SchoolLiveCard live={liveClasses} to={to} />
      <StreamedEarnings
        rows={earnings}
        ready={live}
        staff
        expected={expectedPayments}
      />
    </div>
  );
}

/**
 * How often its bank may change: banks sent in 30 days, since when the live
 * one is live, and the early change staff allowed or why a new bank would
 * be refused now, with "Allow an early bank change".
 */
function BankChanges({
  rules,
  to,
}: {
  rules: SchoolBankRules;
  to: (page: string) => string;
}) {
  const said = bankRulesSaid(rules);
  return (
    <section className="flex flex-col gap-2" data-testid="bank-changes">
      <h3 className="m-0 text-xs font-semibold text-ink-3">Bank changes</h3>
      <dl className="m-0 grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-[auto_1fr]">
        <dt className="text-ink-3">Banks sent in 30 days</dt>
        <dd className="m-0">{said.sends}</dd>
        {said.liveSince ? (
          <>
            <dt className="text-ink-3">Live since</dt>
            <dd className="m-0">{said.liveSince}</dd>
          </>
        ) : null}
        {said.allowed ? (
          <>
            <dt className="text-ink-3">Early change</dt>
            <dd className="m-0">
              <Badge variant="green">{said.allowed}</Badge>
            </dd>
          </>
        ) : null}
      </dl>
      {said.hold ? (
        <Alert>
          <AlertBody>
            <AlertTitle>{said.hold.title}</AlertTitle>
            <AlertDescription>{said.hold.body}</AlertDescription>
            <div className="mt-2">
              <Button asChild size="sm" variant="paper">
                <Link to={to("payments/allow-bank")} preventScrollReset>
                  Allow an early bank change
                </Link>
              </Button>
            </div>
          </AlertBody>
        </Alert>
      ) : null}
    </section>
  );
}

function DealCard({
  schoolId,
  payments,
  deals,
}: {
  schoolId: string;
  payments: SchoolPassInfo | null;
  deals: SchoolDeal[];
}) {
  const consoleSchoolPath = useConsoleSchoolPath();
  const deal = currentDeal(deals);
  const next = upcomingDeal(deals);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          DriveRush's deal
          {deal ? (
            deal.acknowledged_at ? (
              <Badge variant="green">accepted by the owner</Badge>
            ) : (
              <Badge variant="amber">not accepted: no new students</Badge>
            )
          ) : null}
        </CardTitle>
        <CardDescription>
          The percentage of each pass a learner buys through this school that
          DriveRush keeps, for a term. A change is a new deal: the owner is
          emailed the agreement and accepts it on their dashboard. Until they
          accept the deal in force, the school takes no new students; its
          students still renew. Paystack's split follows by itself.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {deal ? (
          <DealFacts
            deal={deal}
            minPriceKes={payments?.min_price_kes ?? SCHOOL_MIN_PRICE_KES}
          />
        ) : (
          <p className="m-0 text-[14px] text-ink-2">
            No deal yet: DriveRush keeps{" "}
            {percentSaid(payments?.driverush_percent ?? DEAL_PERCENT_DEFAULT)}{" "}
            of each pass.
          </p>
        )}
        {next ? (
          <p className="m-0 text-[14px] text-ink-2">
            Next: {percentSaid(next.driverush_percent)} of each pass from{" "}
            {daySaid(next.starts_on)}.
          </p>
        ) : null}
        {deal && !deal.notified_at ? (
          <p className="m-0 text-[13px] text-ink-3">
            Not emailed to the owner yet. A school being set up gets it at the
            hand-over.
          </p>
        ) : deal?.notified_at ? (
          <p className="m-0 text-[13px] text-ink-3">
            Emailed {momentSaid(deal.notified_at)}.
          </p>
        ) : null}
        {payments?.price_below_min ? (
          <Alert>
            <AlertBody>
              <AlertTitle>The school's price is below its minimum</AlertTitle>
              <AlertDescription>
                It charges <Money>{kesSaid(payments.price_kes)}</Money>, below{" "}
                <Money>{kesSaid(payments.min_price_kes)}</Money>. Learners
                cannot pay through it until the owner sets a new price.
              </AlertDescription>
            </AlertBody>
          </Alert>
        ) : null}
        <Button asChild size="sm" variant="paper" className="self-start">
          <Link
            to={consoleSchoolPath(schoolId, "payments/deal")}
            preventScrollReset
          >
            Change deal
          </Link>
        </Button>
        {deals.length > 0 ? <DealHistory deals={deals} staff /> : null}
      </CardContent>
    </Card>
  );
}

function BankReview({
  schoolId,
  payments,
}: {
  schoolId: string;
  payments: SchoolPassInfo;
}) {
  const consoleSchoolPath = useConsoleSchoolPath();
  const to = (decision: "approve" | "decline") =>
    consoleSchoolPath(schoolId, `payments/review/${decision}`);
  return (
    <Card className="border-warning-line">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Bank waiting for you
          <Badge variant="amber">check it</Badge>
        </CardTitle>
        <CardDescription>
          Call the school and check this against their bank letter before
          approving: Paystack cannot check a Kenyan account number. Approving
          shows what Paystack has.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="m-0 grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-[auto_1fr]">
          <dt className="text-ink-3">Bank</dt>
          <dd className="m-0 font-semibold">{payments.pending_bank_label}</dd>
          <dt className="text-ink-3">Account name</dt>
          <dd className="m-0 font-semibold">
            {payments.pending_account_name ?? "Not given"}
          </dd>
          <dt className="text-ink-3">Sent</dt>
          <dd className="m-0">
            {payments.requested_at
              ? WHEN.format(new Date(payments.requested_at))
              : ""}
          </dd>
          {payments.bank_label ? (
            <>
              <dt className="text-ink-3">Replaces</dt>
              <dd className="m-0">{payments.bank_label}</dd>
            </>
          ) : null}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="rush">
            <Link to={to("approve")} preventScrollReset>
              Approve this bank
            </Link>
          </Button>
          <Button asChild variant="paper">
            <Link to={to("decline")} preventScrollReset>
              Turn it down
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
