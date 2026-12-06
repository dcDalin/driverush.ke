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
 * Branch admins keep the Passes page's list of who paid; this page is the
 * owner's. How the money moves is said on the page itself.
 */
import { data } from "react-router";

import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { CsvButton, KIND_LABEL } from "~/components/ledger/ledger-views";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { SkeletonGroup } from "~/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { listSchoolEarnings } from "~/database/billing/school";
import {
  getSchoolBook,
  getTrialBalance,
  listJournal,
} from "~/database/ledger/queries";
import { getMySchoolRole } from "~/database/schools/queries";
import type { TypedSupabaseClient } from "~/database/types";
import { getRequestClient } from "~/lib/auth/require.server";
import {
  daySaid,
  monthParam,
  monthRange,
  monthSaid,
  nairobiEnd,
  nairobiStart,
  previousMonth,
  today,
} from "~/lib/ledger/dates";
import { amount, money } from "~/lib/money";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/money";

const dayBefore = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

type Row = {
  id: string;
  date: string;
  kind: keyof typeof KIND_LABEL;
  learner: string;
  branchId: string | null;
  paid: number;
  driverushFee: number;
  paystackFee: number;
  toYou: number;
  toBank: number;
  /** A learner who joined by themselves also paid DriveRush this (owner, 2026-12-05). */
  selfEnrolFee: number;
};

/** The month's statement from the school's book: what streams in. */
async function readStatement(
  supabase: TypedSupabaseClient,
  bookId: string,
  schoolId: string,
  month: string,
) {
  const { first, last } = monthRange(month);
  const [opening, closing, journal, earnings] = await Promise.all([
    getTrialBalance(supabase, bookId, dayBefore(first)),
    getTrialBalance(supabase, bookId, last),
    listJournal(supabase, {
      bookId: bookId,
      from: first,
      to: last,
      pageSize: 2000,
    }),
    listSchoolEarnings(supabase, schoolId, {
      from: nairobiStart(first),
      to: nairobiEnd(last),
    }),
  ]);
  const email = new Map(earnings.map((e) => [e.payment_id, e.learner_email]));
  const selfFee = new Map(
    earnings.map((e) => [e.payment_id, e.self_enrol_fee_kes]),
  );
  const due = (rows: typeof opening) =>
    rows.find((r) => r.code === "1020")?.balance_kes ?? 0;
  const rows: Row[] = journal.entries
    .map((e) => {
      const line = (code: string) => e.lines.find((l) => l.code === code);
      const paymentId = e.lines.find((l) => l.payment_id)?.payment_id ?? null;
      const dueLine = line("1020");
      return {
        id: e.id,
        date: e.entry_date,
        kind: e.kind,
        learner: (paymentId && email.get(paymentId)) || "",
        branchId: e.lines.find((l) => l.branch_id)?.branch_id ?? null,
        paid: line("4010")?.credit_kes ?? 0,
        driverushFee: line("5010")?.debit_kes ?? 0,
        // Paystack's fee less the part of a self-enrolment fee DriveRush
        // left for it (4020): what the school's share bore.
        paystackFee:
          (line("5020")?.debit_kes ?? 0) - (line("4020")?.credit_kes ?? 0),
        toYou: (dueLine?.debit_kes ?? 0) - (dueLine?.credit_kes ?? 0),
        toBank: line("1010")?.debit_kes ?? 0,
        selfEnrolFee:
          e.kind === "sale" && paymentId ? (selfFee.get(paymentId) ?? 0) : 0,
      };
    })
    .reverse();
  const sales = rows.filter((r) => r.kind === "sale");
  const sum = (
    list: Row[],
    key: "paid" | "driverushFee" | "paystackFee" | "toYou" | "toBank",
  ) => Math.round(list.reduce((t, r) => t + r[key], 0) * 100) / 100;
  return {
    opening: due(opening),
    closing: due(closing),
    rows,
    totals: {
      sold: sales.length,
      paid: sum(sales, "paid"),
      driverushFee: sum(sales, "driverushFee"),
      paystackFee: sum(sales, "paystackFee"),
      toYou: sum(sales, "toYou"),
      toBank: sum(rows, "toBank"),
    },
    byBranch: [...new Set(sales.map((r) => r.branchId))].map((branchId) => {
      const here = sales.filter((r) => r.branchId === branchId);
      return {
        branchId,
        sold: here.length,
        paid: sum(here, "paid"),
        toYou: sum(here, "toYou"),
      };
    }),
  };
}

export type Statement = Awaited<ReturnType<typeof readStatement>>;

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
  const book = ownBook;
  if (!book) {
    return data({ state: "empty" as const, month }, { headers });
  }
  // The checks above held the page; the month's lines stream in behind
  // their place (owner, 2026-12-05).
  return data(
    {
      state: "ok" as const,
      month,
      statement: stream(readStatement(supabase, book.id, schoolId, month)),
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
  "Every line, newest first. DriveRush's fee and Paystack's fee come out of each pass before it reaches you.";

function StatementHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead>Day</TableHead>
        <TableHead>What</TableHead>
        <TableHead className="text-right">Your price</TableHead>
        <TableHead className="text-right">Fees</TableHead>
        <TableHead className="text-right">Yours</TableHead>
      </TableRow>
    </TableHeader>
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
            note={`Learners paid ${money(s.totals.paid)}`}
          />
          <StatTile
            label="Yours"
            value={money(s.totals.toYou)}
            note="After DriveRush's and Paystack's fees"
            tone="good"
          />
          <StatTile label="Paid to your bank" value={money(s.totals.toBank)} />
          <StatTile
            label="Paystack owes you"
            value={money(s.closing)}
            note={`At the month's end (it began at ${money(s.opening)})`}
          />
        </div>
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
              "learner_paid_kes",
              "driverush_fee_kes",
              "paystack_fee_kes",
              "yours_kes",
              "to_your_bank_kes",
              "learner_self_enrolment_fee_to_driverush_kes",
            ]}
            rows={s.rows.map((r) => [
              r.date,
              KIND_LABEL[r.kind],
              r.learner,
              r.branchId ? branch(r.branchId) : "",
              amount(r.paid),
              amount(r.driverushFee),
              amount(r.paystackFee),
              amount(r.toYou),
              amount(r.toBank),
              amount(r.selfEnrolFee),
            ])}
          />
        }
      >
        {s.rows.length === 0 ? (
          <p className="m-0 text-ink-3">Nothing this month.</p>
        ) : (
          <Table>
            <StatementHead />
            <TableBody>
              {s.rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-[13px] whitespace-nowrap">
                    {daySaid(r.date)}
                  </TableCell>
                  <TableCell className="text-[13px]">
                    {r.kind === "payout" ? (
                      `Paystack paid ${money(r.toBank)} to your bank`
                    ) : (
                      <>
                        {KIND_LABEL[r.kind]}
                        {r.learner ? ` · ${r.learner}` : ""}
                        {r.branchId ? ` · ${branch(r.branchId)}` : ""}
                        {r.selfEnrolFee ? (
                          <span className="block text-ink-3">
                            Joined by themselves: they also paid DriveRush a{" "}
                            {money(r.selfEnrolFee)} self-enrolment fee, not from
                            your share
                          </span>
                        ) : null}
                      </>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-[13px] tabular-nums">
                    {r.paid ? money(r.paid) : ""}
                  </TableCell>
                  <TableCell className="text-right text-[13px] text-ink-3 tabular-nums">
                    {r.driverushFee || r.paystackFee
                      ? `${money(r.driverushFee)} + ${money(r.paystackFee)}`
                      : ""}
                  </TableCell>
                  <TableCell className="text-right text-[13px] font-semibold tabular-nums">
                    {r.toYou ? money(r.toYou) : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
                  {b.sold} sold · {money(b.toYou)} yours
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
  <span className="dr-skeleton rounded-full bg-line box-decoration-clone text-transparent">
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
          <StatTile label="Paid to your bank" value={bar("KES 000.00")} />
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
        <Table aria-hidden>
          <StatementHead />
          <TableBody>
            {Array.from({ length: 5 }, (_, i) => (
              <TableRow key={i}>
                <TableCell className="text-[13px] whitespace-nowrap">
                  {bar("0 Dec 2026")}
                </TableCell>
                <TableCell className="text-[13px]">
                  {bar("Sale · learner.name@gmail.com · Nairobi CBD")}
                </TableCell>
                <TableCell className="text-right text-[13px] tabular-nums">
                  {bar("KES 700")}
                </TableCell>
                <TableCell className="text-right text-[13px] text-ink-3 tabular-nums">
                  {bar("KES 300 + KES 10.50")}
                </TableCell>
                <TableCell className="text-right text-[13px] font-semibold tabular-nums">
                  {bar("KES 389.50")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </SkeletonGroup>
  );
}

/** How a learner's payment reaches the school, in six lines. */
function HowMoneyMoves() {
  return (
    <Section title="How your money moves">
      <ol className="m-0 flex list-decimal flex-col gap-2 rounded-3xl border border-line bg-surface py-5 pr-6 pl-11 text-[14.5px] leading-relaxed text-ink-2 shadow-[0_3px_0_0_var(--color-paper-lip)] marker:font-semibold marker:text-ink-3">
        <li>A learner pays your price on Paystack with M-PESA or a card.</li>
        <li>
          Paystack keeps its fee and DriveRush's fee (the share in your
          agreement) and holds the rest for you.
        </li>
        <li>
          A learner who joins by themselves, without your invite, also pays
          DriveRush a self-enrolment fee on top of your price. It never comes
          out of your share; enrol them as your student to stop it.
        </li>
        <li>
          Paystack pays that to your bank, usually two working days later.
        </li>
        <li>Each payout shows here as "Paid to your bank".</li>
        <li>
          "Paystack owes you" is what it holds for you that it has not paid yet.
        </li>
      </ol>
    </Section>
  );
}
