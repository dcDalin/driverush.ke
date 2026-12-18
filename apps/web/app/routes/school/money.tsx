/**
 * `/school/:schoolId/money`: the owner's statement (owner only, owner
 * 2026-11-28), a month at a time (`?month=YYYY-MM`). It is the school's
 * account with DriveRush and Paystack, read from the school's book in the
 * ledger:
 *
 *   - what Paystack owed the school when the month began;
 *   - each pass sold: what the learner paid, DriveRush's fee, Paystack's
 *     fee, and the rest due to the school;
 *   - each payout Paystack made to the school's bank, and any pass reversed;
 *   - what Paystack owes at the month's end; totals per branch; a CSV.
 *
 * Above the month, always (owner, 2026-12-17): today's "Paid to your bank
 * so far" and "Paystack owes you now" (`money_now`), whatever month is
 * picked, even before the first pass.
 *
 * Branch admins keep the Passes page's list of who paid; this page is the
 * owner's. How the money moves is said on the page itself.
 */
import { Money } from "@workspace/ui/components/ui/money";
import { SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { amount, money } from "@workspace/ui/lib/money";
import { cn } from "@workspace/ui/lib/utils";
import { data } from "react-router";

import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  FlowAmount,
  FlowChip,
  FlowLegend,
  FlowMark,
} from "~/components/ledger/flow";
import { FLOW, type Flow } from "~/components/ledger/flow-style";
import { CsvButton, KIND_LABEL } from "~/components/ledger/ledger-views";
import { StreamedMoneyNow } from "~/components/ledger/money-now";
import { PayoutTiming } from "~/components/ledger/payout-timing";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { getSchoolBook } from "~/database/ledger/queries";
import {
  getMoneyNow,
  getSchoolStatement,
  type Statement,
  type StatementRow,
} from "~/database/ledger/statements";
import { getMySchoolRole } from "~/database/schools/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import {
  daySaid,
  monthParam,
  monthSaid,
  payoutDue,
  previousMonth,
  today,
  weekdaySaid,
} from "~/lib/ledger/dates";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/money";

export type { Statement };

const EMPTY_STATEMENT: Statement = {
  opening: 0,
  closing: 0,
  rows: [],
  totals: {
    sold: 0,
    paid: 0,
    driverushFee: 0,
    paystackFee: 0,
    toYou: 0,
    toBank: 0,
  },
  byBranch: [],
};

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const schoolId = params.schoolId;
  // The role and the book at once (one round trip, not two). The book is
  // the owner's to read: anyone else's answer is dropped, never shown.
  const [role, ownBook] = caller.signedIn
    ? await Promise.all([
        getMySchoolRole(supabase, schoolId, caller.userId),
        getSchoolBook(supabase, schoolId).catch(() => null),
      ])
    : [null, null];
  if (role !== "owner")
    return data({ state: "owner-only" as const }, { headers });
  const month = monthParam(url.searchParams.get("month"));
  // Today's two figures, on every month and before the first pass (zeros).
  const now = stream(getMoneyNow(supabase, schoolId));
  const book = ownBook;
  if (!book) {
    return data({ state: "empty" as const, month, now }, { headers });
  }
  // The checks above held the page; the month's lines stream in behind
  // their place (owner, 2026-12-05).
  return data(
    {
      state: "ok" as const,
      month,
      now,
      // One read: the database works the month out (owner, 2026-12-09).
      statement: stream(
        getSchoolStatement(supabase, schoolId, month).then(
          (s) => s ?? EMPTY_STATEMENT,
        ),
      ),
    },
    { headers },
  );
}

export default function SchoolMoney({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  const known = useSeen<Statement>("school-statement");
  const branch = (id: string | null) =>
    d.branches.find((b) => b.id === id)?.name ?? "No branch";
  const months: string[] = [];
  let m = today().slice(0, 7);
  for (let i = 0; i < 12; i++) {
    months.push(m);
    m = previousMonth(m);
  }
  if (loaderData.state === "owner-only") {
    return (
      <PageHeader
        title="Money"
        description="The school's statement is for its owner. Ask the owner for it."
      />
    );
  }
  return (
    <>
      <PageHeader
        title="Money"
        description="DriveRush never holds your money: Paystack pays you directly."
      />
      <StreamedMoneyNow who={{ kind: "school" }} resolve={loaderData.now} />
      <PayoutTiming />
      <HowMoneyMoves />
      <FilterBar params={["month"]}>
        <FilterSelect
          param="month"
          label="Month"
          options={months.map((value) => ({ value, label: monthSaid(value) }))}
        />
      </FilterBar>
      {loaderData.state === "empty" ? (
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
          Your statement starts with the first pass a learner buys through you.
        </p>
      ) : (
        <Streamed
          resolve={loaderData.statement}
          fallback={
            known ? (
              <MonthStatement
                month={loaderData.month}
                s={known}
                branch={branch}
              />
            ) : (
              <StatementSkeleton month={loaderData.month} />
            )
          }
        >
          {(statement) => (
            <>
              <Seen name="school-statement" value={statement} />
              <MonthStatement
                month={loaderData.month}
                s={statement}
                branch={branch}
              />
            </>
          )}
        </Streamed>
      )}
    </>
  );
}

const TILES = "grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4";
const STATEMENT_TITLE = "Statement";
const STATEMENT_LINE =
  "Every shilling, newest first: what each learner paid, what DriveRush and Paystack took, what is yours, and when Paystack paid it to your bank.";

/** The statement's lines, by what they did to the money Paystack holds for you. */
function flowOf(r: StatementRow): Flow {
  if (r.kind === "sale") return "in";
  if (r.kind === "payout") return "out";
  if (r.kind === "refund" || r.kind === "chargeback") return "refund";
  return "neutral";
}

/** "Equity Bank Kenya Ltd ••3868", or what is known of an older bank. */
function bankSaid(r: StatementRow) {
  if (r.bank) return r.bank;
  return r.byHand
    ? "your bank (paid by DriveRush's earlier Paystack account)"
    : "your bank";
}

/** One line of the statement, with where its money went. */
function StatementLine({
  r,
  branch,
}: {
  r: StatementRow;
  branch: (id: string | null) => string;
}) {
  const flow = flowOf(r);
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-4 py-4 sm:grid-cols-[auto_1fr_auto] sm:px-5">
      <FlowMark flow={flow} className="mt-0.5" />
      <div className="min-w-0">
        <p className="m-0 text-[14px] font-semibold text-ink">
          {r.kind === "payout" ? (
            <>Paystack paid {bankSaid(r)}</>
          ) : (
            <>
              {KIND_LABEL[r.kind]}
              {r.learner ? ` · ${r.learner}` : ""}
              {r.branchId ? ` · ${branch(r.branchId)}` : ""}
            </>
          )}
        </p>
        <p className="m-0 text-[12.5px] text-ink-3">
          {daySaid(r.date)}
          {r.reference ? (
            <>
              {" · "}
              <span className="font-mono">{r.reference}</span>
            </>
          ) : null}
          {r.payoutId ? (
            <>
              {" · Paystack payout "}
              <span className="font-mono">{r.payoutId}</span>
            </>
          ) : null}
        </p>
        {r.kind === "sale" ? <SaleTrail r={r} /> : null}
        {r.kind === "payout" ? <PayoutTrail r={r} /> : null}
      </div>
      <div className="col-start-2 flex flex-wrap items-baseline gap-x-3 sm:col-start-3 sm:flex-col sm:items-end sm:gap-0.5 sm:text-right">
        {r.toYou !== 0 ? (
          <FlowAmount
            flow={flow}
            kes={r.kind === "payout" ? -r.toBank : r.toYou}
            className="text-[15px]"
          />
        ) : null}
        {r.owedAfter !== undefined ? (
          <span className="text-[12px] text-ink-3 tabular-nums">
            Paystack owes you <Money>{money(r.owedAfter)}</Money>
          </span>
        ) : null}
      </div>
    </li>
  );
}

/** A pass: the learner's payment taken apart, then whether it is paid out. */
function SaleTrail({ r }: { r: StatementRow }) {
  return (
    <>
      <p className="m-0 mt-2 flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-2">
        <span className="font-semibold whitespace-nowrap">
          Learner paid <Money>{money(r.paid)}</Money>
        </span>
        <span aria-hidden>−</span>
        <FlowChip flow="driverush">
          DriveRush{r.percent ? ` ${r.percent}%` : ""}{" "}
          <Money>{money(r.driverushFee)}</Money>
        </FlowChip>
        <span aria-hidden>−</span>
        <FlowChip flow="paystack">
          Paystack fee <Money>{money(r.paystackFee)}</Money>
        </FlowChip>
        <span aria-hidden>=</span>
        <FlowChip flow="in">
          Yours <Money>{money(r.toYou)}</Money>
        </FlowChip>
      </p>
      {r.selfEnrolFee ? (
        <p className="m-0 mt-1 text-[12.5px] text-ink-3">
          Joined by themselves: they also paid DriveRush a{" "}
          <Money>{money(r.selfEnrolFee)}</Money> self-enrolment fee on top. It
          is not in the sum above and never comes from your share.
        </p>
      ) : null}
      <p className="m-0 mt-1 text-[12.5px]">
        {r.paidOutBy ? (
          <span className={FLOW.out.text}>
            Paid to your bank on {daySaid(r.paidOutOn ?? r.date)} (Paystack
            payout <span className="font-mono">{r.paidOutBy}</span>)
          </span>
        ) : (
          <PayoutWaiting day={r.date} />
        )}
      </p>
    </>
  );
}

/**
 * A pass not paid out yet: the day Paystack should pay it, or, once that
 * day is past, that it is late and DriveRush is checking (the hourly check
 * against Paystack flags it to staff).
 */
function PayoutWaiting({ day }: { day: string }) {
  const due = payoutDue(day);
  return due >= today() ? (
    <span className="text-ink-3">
      Paystack pays it around {weekdaySaid(due)} (two working days after the
      payment). It shows here within an hour of reaching your bank.
    </span>
  ) : (
    <span className="font-semibold text-warning-strong">
      Paystack was due to pay it on {weekdaySaid(due)}. DriveRush is checking
      with Paystack; if it is in your bank already, it shows here soon.
    </span>
  );
}

/** A payout: how many passes it paid, and whether it matches them. */
function PayoutTrail({ r }: { r: StatementRow }) {
  const expected = r.payoutExpected ?? null;
  const differs = expected !== null && Math.abs(expected - r.toBank) >= 0.005;
  return (
    <p className="m-0 mt-2 text-[12.5px]">
      {r.payoutPasses ? (
        <span className="text-ink-2">
          For {r.payoutPasses} {r.payoutPasses === 1 ? "pass" : "passes"}.{" "}
        </span>
      ) : null}
      {expected === null ? null : differs ? (
        <span className="font-semibold text-warning-strong">
          Those passes add up to <Money>{money(expected)}</Money>, not{" "}
          <Money>{money(r.toBank)}</Money>: DriveRush is checking it with
          Paystack.
        </span>
      ) : (
        <span className="text-success-strong">
          Matches those passes to the cent.
        </span>
      )}
      {r.byHand ? (
        <span className="block text-ink-3">
          Paid by DriveRush&apos;s earlier Paystack account and copied here from
          it by DriveRush.
        </span>
      ) : null}
    </p>
  );
}

/** The month as one sum: what Paystack owed, plus yours, less what it paid. */
function MonthSum({ s }: { s: Statement }) {
  const other = s.closing - s.opening - s.totals.toYou + s.totals.toBank;
  return (
    <p className="m-0 flex flex-wrap items-center gap-1.5 rounded-3xl border border-line bg-surface px-5 py-4 text-[13px] text-ink-2 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      <span className="whitespace-nowrap">
        Paystack owed you <Money>{money(s.opening)}</Money>
      </span>
      <span aria-hidden>+</span>
      <FlowChip flow="in">
        Yours this month <Money>{money(s.totals.toYou)}</Money>
      </FlowChip>
      <span aria-hidden>−</span>
      <FlowChip flow="out">
        Paid to your bank <Money>{money(s.totals.toBank)}</Money>
      </FlowChip>
      {Math.abs(other) >= 0.005 ? (
        <>
          <span aria-hidden>{other < 0 ? "−" : "+"}</span>
          <FlowChip flow={other < 0 ? "refund" : "neutral"}>
            Refunds and corrections <Money>{money(Math.abs(other))}</Money>
          </FlowChip>
        </>
      ) : null}
      <span aria-hidden>=</span>
      <span className="font-semibold whitespace-nowrap text-ink">
        Paystack owes you <Money>{money(s.closing)}</Money>
      </span>
    </p>
  );
}

function MonthStatement({
  month,
  s,
  branch,
}: {
  month: string;
  s: Statement;
  branch: (id: string | null) => string;
}) {
  return (
    <>
      <Section title={monthSaid(month)}>
        <div className={TILES}>
          <StatTile
            label="Passes sold"
            value={String(s.totals.sold)}
            note={
              <>
                Learners paid <Money>{money(s.totals.paid)}</Money>
              </>
            }
          />
          <StatTile
            label="Yours"
            value={<Money>{money(s.totals.toYou)}</Money>}
            note={
              <>
                After DriveRush <Money>{money(s.totals.driverushFee)}</Money>{" "}
                and Paystack <Money>{money(s.totals.paystackFee)}</Money>
              </>
            }
            tone="good"
          />
          <StatTile
            label="Paid to your bank"
            value={<Money>{money(s.totals.toBank)}</Money>}
            note={`Payouts in ${monthSaid(month)}`}
          />
          <StatTile
            label="Paystack owes you"
            value={<Money>{money(s.closing)}</Money>}
            note={
              <>
                At the month's end (it began at{" "}
                <Money>{money(s.opening)}</Money>)
              </>
            }
          />
        </div>
        <MonthSum s={s} />
      </Section>
      <Section
        title={STATEMENT_TITLE}
        description={STATEMENT_LINE}
        actions={
          <CsvButton
            name={`statement-${month}.csv`}
            header={[
              "date",
              "what",
              "learner",
              "branch",
              "paystack_reference",
              "learner_paid_kes",
              "driverush_percent",
              "driverush_fee_kes",
              "paystack_fee_kes",
              "yours_kes",
              "to_your_bank_kes",
              "paystack_payout",
              "paid_out_on",
              "paystack_owes_you_after_kes",
              "learner_self_enrolment_fee_to_driverush_kes",
            ]}
            rows={s.rows.map((r) => [
              r.date,
              KIND_LABEL[r.kind],
              r.learner,
              r.branchId ? branch(r.branchId) : "",
              r.reference ?? "",
              amount(r.paid),
              r.percent ? String(r.percent) : "",
              amount(r.driverushFee),
              amount(r.paystackFee),
              amount(r.toYou),
              amount(r.toBank),
              r.payoutId ?? r.paidOutBy ?? "",
              r.kind === "payout" ? r.date : (r.paidOutOn ?? ""),
              r.owedAfter === undefined ? "" : amount(r.owedAfter),
              amount(r.selfEnrolFee),
            ])}
          />
        }
      >
        <FlowLegend
          flows={["in", "driverush", "paystack", "out", "refund"]}
          labels={{
            in: "Yours",
            driverush: "DriveRush's fee",
            paystack: "Paystack's fee",
            out: "Paid to your bank",
            refund: "Refunded",
          }}
          className="mb-3"
        />
        {s.rows.length === 0 ? (
          <p className="m-0 text-ink-3">Nothing this month.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
            {s.rows.map((r) => (
              <StatementLine key={r.id} r={r} branch={branch} />
            ))}
          </ul>
        )}
      </Section>
      {s.byBranch.length > 1 ? (
        <Section title="By branch">
          <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
            {s.byBranch.map((b) => (
              <li
                key={b.branchId ?? "none"}
                className="flex justify-between gap-2 px-5 py-3 text-[14px]"
              >
                <span>{branch(b.branchId)}</span>
                <span className="tabular-nums">
                  {b.sold} sold · <Money>{money(b.toYou)}</Money> yours
                </span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}

/** A figure's or a line's place: typical text, unseen, so it wraps alike. */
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
 * The month before its lines are read (owner, 2026-12-05): the month, the
 * tiles' labels, the statement's heading and table head drawn for real;
 * the figures and a few lines as bars. How many lines the month has is not
 * known, so the table holds five.
 */
function StatementSkeleton({ month }: { month: string }) {
  return (
    <SkeletonGroup label="Loading the statement" className="contents">
      <Section title={monthSaid(month)}>
        <div aria-hidden className={TILES}>
          <StatTile
            label="Passes sold"
            value={bar("00")}
            note={bar("Learners paid KES 00,000")}
          />
          <StatTile
            label="Yours"
            value={bar("KES 0,000.00")}
            note="After DriveRush's and Paystack's fees"
            tone="good"
          />
          <StatTile
            label="Paid to your bank"
            value={bar("KES 000.00")}
            note={`Payouts in ${monthSaid(month)}`}
          />
          <StatTile
            label="Paystack owes you"
            value={bar("KES 00,000.00")}
            note={bar("At the month's end (it began at KES 0,000)")}
          />
        </div>
      </Section>
      <Section
        title={STATEMENT_TITLE}
        description={STATEMENT_LINE}
        actions={<CsvButton name="statement.csv" header={[]} rows={[]} />}
      >
        <ul
          aria-hidden
          className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <li
              key={i}
              className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-4 py-4 sm:grid-cols-[auto_1fr_auto] sm:px-5"
            >
              <span className="dr-skeleton size-8 rounded-full bg-line" />
              <div className="flex min-w-0 flex-col gap-1 text-[13px]">
                {bar("Pass sold · learner.name@gmail.com · Nairobi CBD")}
                {bar("0 Dec 2026 · dr_0000000000")}
                {bar(
                  "Learner paid KES 700 − DriveRush KES 175 − Paystack KES 10.50",
                )}
              </div>
              <div className="col-start-2 text-[13px] sm:col-start-3 sm:text-right">
                {bar("+KES 514.50")}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </SkeletonGroup>
  );
}

/** How a learner's payment reaches the school, in six lines, in the statement's colours. */
function HowMoneyMoves() {
  return (
    <Section title="How your money moves">
      <ol className="m-0 flex list-decimal flex-col gap-2 rounded-3xl border border-line bg-surface py-5 pr-6 pl-11 text-[14.5px] leading-relaxed text-ink-2 shadow-[0_3px_0_0_var(--color-paper-lip)] marker:font-semibold marker:text-ink-3">
        <li>A learner pays your price on Paystack with M-PESA or a card.</li>
        <li>
          Paystack takes DriveRush's fee (the percentage in your agreement,
          marked amber) and its own fee (marked pink) off each payment, and
          holds the rest for you (green).
        </li>
        <li>
          A learner who joins by themselves, without your invite, also pays
          DriveRush a self-enrolment fee on top of your price. It never comes
          out of your share; enrol them as your student to stop it.
        </li>
        <li>
          Paystack pays that to your bank two working days after the payment (a
          Friday&apos;s payment on Tuesday).
        </li>
        <li>
          Each payout shows here as "Paid to your bank" (blue), with the passes
          it paid; each pass says which payout paid it.
        </li>
        <li>
          "Paystack owes you" is what it holds for you that it has not paid yet.
        </li>
      </ol>
    </Section>
  );
}
