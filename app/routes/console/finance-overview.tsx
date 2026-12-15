/**
 * `/console/finance`: the month in DriveRush's books, on accrual. What was
 * sold, what was earned (a pass is earned over its days), what is still
 * owed in service (unearned), Paystack's fees, what Paystack holds before
 * paying out, and what needs someone: chargebacks, payouts that do not
 * match their sales, and the hourly check against Paystack (owner,
 * 2026-12-15; hourly since 2026-12-16) with its "Check now".
 */
import { data, Link } from "react-router";

import { Section, StatTile } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Money } from "~/components/ui/money";
import { SkeletonGhost } from "~/components/ui/skeleton";
import {
  getPaystackCheck,
  type PaystackCheck,
} from "~/database/ledger/paystack-check";
import { type JournalEntry, listJournal } from "~/database/ledger/queries";
import {
  type FinanceFigures,
  getFinanceOverview,
} from "~/database/ledger/statements";
import type { TypedSupabaseClient } from "~/database/types";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { useInlineAction } from "~/lib/forms/use-inline-action";
import { kenyaDate } from "~/lib/kenya-dates";
import { monthParam, monthRange, monthSaid } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import {
  CHECK_LATE_HOURS,
  checkIsLate,
  issueLine,
} from "~/lib/ledger/paystack-check";
import { money } from "~/lib/money";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/finance-overview";

/**
 * The month's figures and what needs someone: the figures from one
 * database function (owner, 2026-12-09), the year's latest chargebacks
 * beside them.
 */
async function readOverview(
  supabase: TypedSupabaseClient,
  month: string,
): Promise<FinanceOverview> {
  const [overview, chargebacks, paystack] = await Promise.all([
    getFinanceOverview(supabase, month),
    listJournal(supabase, {
      kind: "chargeback",
      from: `${monthRange(month).first.slice(0, 4)}-01-01`,
      pageSize: 10,
    }),
    getPaystackCheck(supabase),
  ]);
  // No book yet is caught by the loader: nothing to add up then.
  if (!overview) throw new Error("DriveRush's book is missing");
  return {
    ...overview,
    chargebacks: chargebacks.entries.slice(0, 10),
    paystack,
  };
}

export type FinanceOverview = FinanceFigures & {
  chargebacks: JournalEntry[];
  paystack: PaystackCheck | null;
};

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const f = await financeContext(context, url, consoleGateOf(router));
  const { headers, supabase } = f.context;
  if (!f.gate.ok) return data(GATED, { headers });
  const month = monthParam(url.searchParams.get("month"));
  if (!f.platform) {
    return data({ empty: true as const, month }, { headers });
  }
  // The month holds the page; its figures stream in behind their tiles
  // (owner, 2026-12-05).
  return data(
    {
      empty: false as const,
      month,
      read: stream(readOverview(supabase, month)),
    },
    { headers },
  );
}

/** "Check now" (staff; the database checks again). */
export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function FinanceOverview({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (loaderData.empty) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
        The books start with the first pass sold. Nothing has been posted yet.
      </p>
    );
  }
  const { month, read } = loaderData;
  return (
    <Streamed
      resolve={read}
      fallback={
        <SkeletonGhost label="Reading the books" className="contents">
          <Overview month={month} r={STAND_IN} />
        </SkeletonGhost>
      }
    >
      {(r) => <Overview month={month} r={r} />}
    </Streamed>
  );
}

/** Typical figures for the overview drawn as a ghost while the books are read. */
const STAND_IN: FinanceOverview = {
  balanced: true,
  // Typical lengths: shillings and cents where a book's figures have them.
  figures: {
    sold: 26900,
    earnedPasses: 30473.82,
    earnedFees: 26950.38,
    refunds: 0,
    fees: 183,
    chargebacks: 195.74,
    unearned: 40327.54,
    atPaystack: 102947,
    bank: 300,
  },
  chargebacks: [],
  mismatched: [],
  paystack: null,
};

function Overview({ month, r }: { month: string; r: FinanceOverview }) {
  const { figures: x, balanced, chargebacks, mismatched, paystack } = r;
  const earned = x.earnedPasses + x.earnedFees - x.refunds;
  return (
    <>
      <Section
        title={monthSaid(month)}
        description="Sold is what learners paid DriveRush this month; earned is the part of every running pass that was used this month."
      >
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatTile
            label="Sold"
            value={<Money>{money(x.sold)}</Money>}
            note="Our share of passes paid"
            to="/console/finance/journal?kind=sale"
          />
          <StatTile
            label="Earned"
            value={<Money>{money(earned)}</Money>}
            note={
              <>
                Passes <Money>{money(x.earnedPasses)}</Money> · school fees{" "}
                <Money>{money(x.earnedFees)}</Money>
              </>
            }
            to="/console/finance/statements"
            tone="good"
          />
          <StatTile
            label="Paystack fees"
            value={<Money>{money(x.fees)}</Money>}
            note="On our own passes"
            to="/console/finance/accounts?code=5010"
          />
          <StatTile
            label="Refunds and chargebacks"
            value={<Money>{money(x.refunds + x.chargebacks)}</Money>}
            to="/console/finance/journal?kind=chargeback"
            tone={x.refunds + x.chargebacks > 0 ? "warn" : "neutral"}
          />
        </div>
      </Section>
      <Section title="Today" description="Balances in DriveRush's books.">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          <StatTile
            label="Unearned"
            value={<Money>{money(x.unearned)}</Money>}
            note="Days of passes still to give"
            to="/console/finance/accounts?code=2010"
          />
          <StatTile
            label="At Paystack"
            value={<Money>{money(x.atPaystack)}</Money>}
            note="Collected, not yet paid out"
            to="/console/finance/accounts?code=1020"
          />
          <StatTile
            label="Paid to our bank"
            value={<Money>{money(x.bank)}</Money>}
            to="/console/finance/payouts"
          />
        </div>
      </Section>
      <Section title="Needs someone">
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[14px]">
          <li className="flex items-center gap-2">
            <Badge variant={balanced ? "green" : "rush"}>
              {balanced ? "OK" : "Check"}
            </Badge>
            {balanced
              ? "The trial balance balances."
              : "The trial balance does not balance: tell DriveRush tech."}
          </li>
          {chargebacks.map((e) => (
            <li key={e.id} className="flex items-center gap-2">
              <Badge variant="rush">Chargeback</Badge>
              {e.memo} ({e.book}, {e.entry_date}): ask Paystack how it was taken
              back, then adjust if needed.
            </li>
          ))}
          {mismatched.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <Badge variant="amber">Payout</Badge>
              <Link
                to="/console/finance/payouts"
                className="underline underline-offset-2"
              >
                {s.school ?? "DriveRush"} payout {s.paystack_id} on{" "}
                {s.settled_on}: <Money>{money(s.amount_kes)}</Money> paid,{" "}
                <Money>{money(s.expected_kes ?? 0)}</Money> expected
              </Link>
            </li>
          ))}
          {chargebacks.length === 0 && mismatched.length === 0 && balanced ? (
            <li className="text-ink-3">Nothing to look at.</li>
          ) : null}
        </ul>
      </Section>
      <PaystackCheckSection check={paystack} />
    </>
  );
}

/** Where "Check now" posts: this index route's own action. */
const HERE = "/console/finance?index";

/**
 * The latest check against Paystack: Paystack is the source of truth for
 * money, DriveRush's books its copy. Every hour (and on "Check now") the
 * payments function imports the payouts and compares the last day's
 * payments both ways (the first run after 05:00 Nairobi the week's), every
 * sale's payout and every payout's sales; anything that does not match is
 * listed here with what to do, and staff are told. A run under way says
 * how far along it is.
 */
/** What each kind of run reads. */
const KIND_SAID = {
  hourly: "hourly: the last day's payments",
  daily: "the day's: the last week's payments",
  manual: "Check now: the last day's payments",
} as const;

function runningLine(run: NonNullable<PaystackCheck["running"]>): string {
  const done = run.total - run.left;
  return `A check is under way: ${done} of ${run.total} ${run.total === 1 ? "job" : "jobs"} done. The result shows here when the last one is.`;
}

function PaystackCheckSection({ check }: { check: PaystackCheck | null }) {
  const inline = useInlineAction("paystack-check", HERE);
  const late = check ? checkIsLate(check.checked_at, Date.now()) : false;
  const when = check
    ? kenyaDate(new Date(check.checked_at), {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Nairobi",
      })
    : null;
  return (
    <Section
      title="In step with Paystack"
      description="Paystack is the source of truth for money. Every hour DriveRush imports Paystack's payouts and compares the payments, every sale's payout and every payout's sales with Paystack's own (once a day the whole week's payments)."
      actions={
        <Button
          variant="paper"
          size="sm"
          className="rounded-full"
          isLoading={inline.busy}
          disabled={inline.busy}
          onClick={() => void inline.submit({ intent: "check-paystack" })}
        >
          Check now
        </Button>
      }
    >
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[14px]">
        {check?.running ? (
          <li className="flex items-center gap-2">
            <Badge variant="blue">Checking</Badge>
            {runningLine(check.running)}
          </li>
        ) : null}
        {!check ? (
          <li className="text-ink-3">
            Not checked yet: the first check runs within the hour, or press
            Check now.
          </li>
        ) : (
          <>
            <li className="flex flex-wrap items-center gap-2">
              <Badge variant={check.ok ? "green" : "rush"}>
                {check.ok ? "OK" : "Check"}
              </Badge>
              <span>
                Checked {when}
                {check.kind ? ` (${KIND_SAID[check.kind]})` : ""}
                {check.paystack_payments === null
                  ? "."
                  : `: ${check.paystack_payments} of Paystack's payments read.`}{" "}
                {check.ok
                  ? "Everything matches."
                  : `${check.issues.length} ${check.issues.length === 1 ? "thing does" : "things do"} not match.`}
              </span>
            </li>
            {late ? (
              <li className="flex items-center gap-2">
                <Badge variant="amber">Late</Badge>
                The hourly check has not finished for over {
                  CHECK_LATE_HOURS
                }{" "}
                hours: tell DriveRush tech.
              </li>
            ) : null}
            {check.issues.map((issue, n) => {
              const line = issueLine(issue);
              return (
                <li key={n} className="flex items-start gap-2">
                  <Badge variant="amber" className="shrink-0">
                    {line.badge}
                  </Badge>
                  <span>
                    {line.text} <span className="text-ink-3">{line.todo}</span>
                  </span>
                </li>
              );
            })}
            {check.business ? (
              <li className="text-ink-3">
                Paystack business {check.business}
                {check.business_since
                  ? ` since ${kenyaDate(new Date(check.business_since), {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Africa/Nairobi",
                    })}`
                  : ""}
                . Payments and payouts before it are the older business&apos;s
                and are not checked here.
              </li>
            ) : null}
            {check.paystack_balance_kes !== null ? (
              <li className="text-ink-3">
                Paystack&apos;s balance{" "}
                <Money>{money(check.paystack_balance_kes)}</Money>; At Paystack
                in our books{" "}
                <Money>{money(check.books_at_paystack_kes ?? 0)}</Money>.
                Paystack does not say what its balance holds, so the two are
                shown side by side, not compared.
              </li>
            ) : null}
          </>
        )}
      </ul>
    </Section>
  );
}
