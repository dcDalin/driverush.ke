/**
 * `/console/finance/statements`: a book's financial statements. The trial
 * balance and the balance sheet on a day (`?as=`, today by default), and
 * the income statement for each month of the last year (`?book=`).
 */
import {
  SkeletonGhost,
  SkeletonGroup,
} from "@workspace/ui/components/ui/skeleton";
import { amount } from "@workspace/ui/lib/money";
import { data } from "react-router";

import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  BalanceSheetView,
  BookPicker,
  CsvButton,
  IncomeStatementView,
  TrialBalanceTable,
} from "~/components/ledger/ledger-views";
import { FilterBar } from "~/components/list/filter-bar";
import {
  getMonthly,
  getStatementShape,
  getTrialBalance,
} from "~/database/ledger/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { dayParam, today } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import {
  type BalanceSheet,
  balanceSheet,
  type IncomeStatement,
  incomeStatements,
  type MonthlyRow,
  type TrialBalanceRow,
} from "~/lib/ledger/reports";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/finance-statements";

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const f = await financeContext(context, url, consoleGateOf(router));
  const { headers, supabase } = f.context;
  if (!f.gate.ok) return data(GATED, { headers });
  if (!f.book) return data({ empty: true as const }, { headers });
  const asOf = dayParam(url.searchParams.get("as"), today());
  const yearAgo = `${Number(asOf.slice(0, 4)) - 1}${asOf.slice(4, 8)}01`;
  // The chart of accounts and the first entry's day hold the page (two
  // small reads): the trial balance waits with its real accounts, and the
  // statements in their real shape. The figures stream in behind them
  // (owner, 2026-12-05).
  const book = f.book;
  const read = stream(
    Promise.all([
      getTrialBalance(supabase, book.id, asOf),
      getMonthly(supabase, book.id, yearAgo, asOf),
    ]).then(([tb, monthly]) => ({
      tb,
      sheet: balanceSheet(tb),
      months: incomeStatements(monthly).reverse(),
    })),
  );
  const shape = await getStatementShape(supabase, book.id);
  return data(
    {
      empty: false as const,
      books: f.books,
      book,
      asOf,
      yearAgo,
      shape,
      read,
    },
    { headers },
  );
}

type StatementAccount = Awaited<
  ReturnType<typeof getStatementShape>
>["accounts"][number];

type Statements = {
  tb: TrialBalanceRow[];
  sheet: BalanceSheet;
  months: IncomeStatement[];
};

/**
 * The statements as they will be drawn, from the chart alone: every
 * account with a figure, the balance sheet of the accounts in use, and a
 * month for each since the first entry (at most a year back), each with
 * every revenue and expense account. Built by the same functions as the
 * real ones, so the shape is theirs.
 */
function standIn(
  shape: { accounts: StatementAccount[]; firstEntry: string | null },
  yearAgo: string,
  asOf: string,
): Statements {
  // Figures of a book's usual lengths (six digits and cents). Equity stays
  // at nil until a year is closed: the profit to date (revenue above
  // expenses, from their credits and debits) shows as its own line.
  const tb: TrialBalanceRow[] = shape.accounts.map((a) => {
    const used = a.is_active && a.type !== "equity";
    return {
      code: a.code,
      name: a.name,
      type: a.type,
      normal_side:
        a.type === "asset" || a.type === "expense" ? "debit" : "credit",
      debit_kes: a.type === "expense" ? 40000.55 : 0,
      credit_kes: a.type === "revenue" ? 100000.55 : 0,
      balance_kes: used ? 100000.55 : 0,
    };
  });
  const from =
    shape.firstEntry && shape.firstEntry > yearAgo ? shape.firstEntry : yearAgo;
  const monthly: MonthlyRow[] = [];
  if (shape.firstEntry) {
    for (let m = from.slice(0, 7); m <= asOf.slice(0, 7); m = nextMonth(m)) {
      for (const a of shape.accounts) {
        if (!a.is_active) continue;
        if (a.type !== "revenue" && a.type !== "expense") continue;
        monthly.push({
          month: `${m}-01`,
          code: a.code,
          name: a.name,
          type: a.type,
          debit_kes: a.type === "expense" ? 1000 : 0,
          credit_kes: a.type === "revenue" ? 1000 : 0,
        });
      }
    }
  }
  return {
    tb,
    sheet: balanceSheet(tb),
    months: incomeStatements(monthly).reverse(),
  };
}

function nextMonth(month: string) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

export default function FinanceStatements({
  loaderData,
}: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (loaderData.empty) return <p className="text-ink-3">No books yet.</p>;
  const { books, book, asOf, yearAgo, shape, read } = loaderData;
  const accountTo = (code: string) =>
    `/console/finance/accounts?book=${book.id}&code=${code}`;
  const waiting = standIn(shape, yearAgo, asOf);
  return (
    <>
      <FilterBar params={["book"]}>
        <BookPicker books={books} />
      </FilterBar>
      <Section
        title="Trial balance"
        description="Every account's debits and credits to date. The first check of any books: the totals are equal."
        actions={
          <Streamed resolve={read} fallback={tbCsv(asOf, [])} error={null}>
            {(r) => tbCsv(asOf, r.tb)}
          </Streamed>
        }
      >
        <Streamed
          resolve={read}
          fallback={
            <SkeletonGroup label="Reading the trial balance">
              {/* The accounts are real, the figures not yet: hidden from
                  screen readers, which hear "Reading the trial balance". */}
              <div aria-hidden>
                <TrialBalanceTable rows={waiting.tb} waiting />
              </div>
            </SkeletonGroup>
          }
        >
          {(r) => <TrialBalanceTable rows={r.tb} accountTo={accountTo} />}
        </Streamed>
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Balance sheet">
          <Streamed
            resolve={read}
            fallback={
              <SkeletonGhost label="Reading the balance sheet">
                <BalanceSheetView sheet={waiting.sheet} asOf={asOf} />
              </SkeletonGhost>
            }
          >
            {(r) => <BalanceSheetView sheet={r.sheet} asOf={asOf} />}
          </Streamed>
        </Section>
        <Section
          title="Income statement"
          description="Accrual: revenue is what passes earned in the month, not what was paid."
          actions={
            <Streamed resolve={read} fallback={isCsv([])} error={null}>
              {(r) => isCsv(r.months)}
            </Streamed>
          }
        >
          <Streamed
            resolve={read}
            fallback={
              <SkeletonGhost label="Reading the income statement">
                <Months months={waiting.months} />
              </SkeletonGhost>
            }
          >
            {(r) => <Months months={r.months} />}
          </Streamed>
        </Section>
      </div>
    </>
  );
}

function tbCsv(asOf: string, tb: TrialBalanceRow[]) {
  return (
    <CsvButton
      name={`trial-balance-${asOf}.csv`}
      header={[
        "code",
        "account",
        "type",
        "debit_kes",
        "credit_kes",
        "balance_kes",
      ]}
      rows={tb.map((r) => [
        r.code,
        r.name,
        r.type,
        amount(r.debit_kes),
        amount(r.credit_kes),
        amount(r.balance_kes),
      ])}
    />
  );
}

function isCsv(months: IncomeStatement[]) {
  return (
    <CsvButton
      name="income-statement.csv"
      header={["month", "revenue_kes", "expenses_kes", "profit_kes"]}
      rows={months.map((m) => [
        m.month.slice(0, 7),
        amount(m.totalRevenue),
        amount(m.totalExpenses),
        amount(m.profit),
      ])}
    />
  );
}

function Months({ months }: { months: IncomeStatement[] }) {
  return (
    <div className="flex flex-col gap-3">
      {months.length === 0 ? (
        <p className="m-0 text-ink-3">Nothing earned yet.</p>
      ) : null}
      {months.map((m) => (
        <IncomeStatementView key={m.month} statement={m} />
      ))}
    </div>
  );
}
