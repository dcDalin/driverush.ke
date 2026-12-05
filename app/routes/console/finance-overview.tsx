/**
 * `/console/finance`: the month in DriveRush's books, on accrual. What was
 * sold, what was earned (a pass is earned over its days), what is still
 * owed in service (unearned), Paystack's fees, what Paystack holds before
 * paying out, and what needs someone: chargebacks and payouts that do not
 * match their sales.
 */
import { data, Link } from "react-router";

import { Section, StatTile } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { Badge } from "~/components/ui/badge";
import { SkeletonGhost } from "~/components/ui/skeleton";
import {
  getMonthly,
  getTrialBalance,
  listJournal,
  listSettlements,
} from "~/database/ledger/queries";
import type { TypedSupabaseClient } from "~/database/types";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { monthParam, monthRange, monthSaid, today } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import { trialBalanceTotals } from "~/lib/ledger/reports";
import { money } from "~/lib/money";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/finance-overview";

/** The month's figures and what needs someone, from the books. */
async function readOverview(
  supabase: TypedSupabaseClient,
  platformId: string,
  month: string,
) {
  const { first, last } = monthRange(month);
  const [tb, monthly, chargebacks, settlements] = await Promise.all([
    getTrialBalance(supabase, platformId, today()),
    getMonthly(supabase, platformId, first, last),
    listJournal(supabase, {
      kind: "chargeback",
      from: `${monthRange(month).first.slice(0, 4)}-01-01`,
    }),
    listSettlements(supabase),
  ]);
  const balance = (code: string) =>
    tb.find((r) => r.code === code)?.balance_kes ?? 0;
  const moved = (code: string, side: "debit" | "credit") =>
    monthly
      .filter((r) => r.code === code)
      .reduce(
        (t, r) =>
          t +
          (side === "debit"
            ? r.debit_kes - r.credit_kes
            : r.credit_kes - r.debit_kes),
        0,
      );
  return {
    balanced: trialBalanceTotals(tb).balanced,
    figures: {
      sold: monthly
        .filter((r) => r.code === "2010")
        .reduce((t, r) => t + r.credit_kes, 0),
      earnedPasses: moved("4010", "credit"),
      earnedFees: moved("4020", "credit"),
      refunds: moved("4090", "debit"),
      fees: moved("5010", "debit"),
      chargebacks: moved("5020", "debit"),
      unearned: balance("2010"),
      atPaystack: balance("1020"),
      bank: balance("1010"),
    },
    chargebacks: chargebacks.entries.slice(0, 10),
    mismatched: settlements.filter(
      (s) =>
        s.expected_kes !== null &&
        Math.abs(s.expected_kes - s.amount_kes) >= 0.01,
    ),
  };
}

export type FinanceOverview = Awaited<ReturnType<typeof readOverview>>;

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
      read: stream(readOverview(supabase, f.platform.id, month)),
    },
    { headers },
  );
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
};

function Overview({ month, r }: { month: string; r: FinanceOverview }) {
  const { figures: x, balanced, chargebacks, mismatched } = r;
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
            value={money(x.sold)}
            note="Our share of passes paid"
            to="/console/finance/journal?kind=sale"
          />
          <StatTile
            label="Earned"
            value={money(earned)}
            note={`Passes ${money(x.earnedPasses)} · school fees ${money(x.earnedFees)}`}
            to="/console/finance/statements"
            tone="good"
          />
          <StatTile
            label="Paystack fees"
            value={money(x.fees)}
            note="On our own passes"
            to="/console/finance/accounts?code=5010"
          />
          <StatTile
            label="Refunds and chargebacks"
            value={money(x.refunds + x.chargebacks)}
            to="/console/finance/journal?kind=chargeback"
            tone={x.refunds + x.chargebacks > 0 ? "warn" : "neutral"}
          />
        </div>
      </Section>
      <Section title="Today" description="Balances in DriveRush's books.">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          <StatTile
            label="Unearned"
            value={money(x.unearned)}
            note="Days of passes still to give"
            to="/console/finance/accounts?code=2010"
          />
          <StatTile
            label="At Paystack"
            value={money(x.atPaystack)}
            note="Collected, not yet paid out"
            to="/console/finance/accounts?code=1020"
          />
          <StatTile
            label="Paid to our bank"
            value={money(x.bank)}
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
                {s.settled_on}: {money(s.amount_kes)} paid,{" "}
                {money(s.expected_kes ?? 0)} expected
              </Link>
            </li>
          ))}
          {chargebacks.length === 0 && mismatched.length === 0 && balanced ? (
            <li className="text-ink-3">Nothing to look at.</li>
          ) : null}
        </ul>
      </Section>
    </>
  );
}
