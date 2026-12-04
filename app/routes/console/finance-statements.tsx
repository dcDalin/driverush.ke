/**
 * `/console/finance/statements`: a book's financial statements. The trial
 * balance and the balance sheet on a day (`?as=`, today by default), and
 * the income statement for each month of the last year (`?book=`).
 */
import { data } from "react-router";

import { Section } from "~/components/console/shell";
import {
  BalanceSheetView,
  BookPicker,
  CsvButton,
  IncomeStatementView,
  TrialBalanceTable,
} from "~/components/ledger/ledger-views";
import { FilterBar } from "~/components/list/filter-bar";
import { getMonthly, getTrialBalance } from "~/database/ledger/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { dayParam, today } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import { balanceSheet, incomeStatements } from "~/lib/ledger/reports";
import { amount } from "~/lib/money";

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
  const [tb, monthly] = await Promise.all([
    getTrialBalance(supabase, f.book.id, asOf),
    getMonthly(supabase, f.book.id, yearAgo, asOf),
  ]);
  return data(
    {
      empty: false as const,
      books: f.books,
      book: f.book,
      asOf,
      tb,
      sheet: balanceSheet(tb),
      months: incomeStatements(monthly).reverse(),
    },
    { headers },
  );
}

export default function FinanceStatements({
  loaderData,
}: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (loaderData.empty) return <p className="text-ink-3">No books yet.</p>;
  const { books, book, asOf, tb, sheet, months } = loaderData;
  const accountTo = (code: string) =>
    `/console/finance/accounts?book=${book.id}&code=${code}`;
  return (
    <>
      <FilterBar params={["book"]}>
        <BookPicker books={books} />
      </FilterBar>
      <Section
        title="Trial balance"
        description="Every account's debits and credits to date. The first check of any books: the totals are equal."
        actions={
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
        }
      >
        <TrialBalanceTable rows={tb} accountTo={accountTo} />
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Balance sheet">
          <BalanceSheetView sheet={sheet} asOf={asOf} />
        </Section>
        <Section
          title="Income statement"
          description="Accrual: revenue is what passes earned in the month, not what was paid."
          actions={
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
          }
        >
          <div className="flex flex-col gap-3">
            {months.length === 0 ? (
              <p className="m-0 text-ink-3">Nothing earned yet.</p>
            ) : null}
            {months.map((m) => (
              <IncomeStatementView key={m.month} statement={m} />
            ))}
          </div>
        </Section>
      </div>
    </>
  );
}
