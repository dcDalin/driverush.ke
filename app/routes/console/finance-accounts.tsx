/**
 * `/console/finance/accounts`: one account's ledger (`?book=&code=`) between
 * two days (`?from=&to=`, this month by default): the opening balance, each
 * line with its running balance, and the closing balance.
 */
import { data } from "react-router";

import { Section } from "~/components/console/shell";
import {
  BookPicker,
  CsvButton,
  KIND_LABEL,
} from "~/components/ledger/ledger-views";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { getTrialBalance, listAccountLines } from "~/database/ledger/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { dayParam, daySaid, monthRange, today } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import { amount, money } from "~/lib/money";

import type { Route } from "./+types/finance-accounts";

const dayBefore = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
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
  if (!f.book) return data({ empty: true as const }, { headers });
  const { first } = monthRange(today());
  const from = dayParam(url.searchParams.get("from"), first);
  const to = dayParam(url.searchParams.get("to"), today());
  const accounts = await getTrialBalance(supabase, f.book.id, dayBefore(from));
  const code =
    accounts.find((a) => a.code === url.searchParams.get("code"))?.code ??
    accounts[0]?.code ??
    "1020";
  const account = accounts.find((a) => a.code === code)!;
  const lines = await listAccountLines(supabase, f.book.id, code, from, to);
  let running = account?.balance_kes ?? 0;
  const debitNormal = account?.normal_side === "debit";
  const rows = lines.map((l) => {
    running += debitNormal
      ? l.debit_kes - l.credit_kes
      : l.credit_kes - l.debit_kes;
    return { ...l, balance: Math.round(running * 100) / 100 };
  });
  return data(
    {
      empty: false as const,
      books: f.books,
      accounts: accounts.map((a) => ({ code: a.code, name: a.name })),
      account: { code, name: account?.name ?? code },
      opening: account?.balance_kes ?? 0,
      closing: Math.round(running * 100) / 100,
      from,
      to,
      rows,
    },
    { headers },
  );
}

export default function FinanceAccounts({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (loaderData.empty) return <p className="text-ink-3">No books yet.</p>;
  const { books, accounts, account, opening, closing, from, to, rows } =
    loaderData;
  return (
    <Section
      title={`${account.code} ${account.name}`}
      description={`${daySaid(from)} to ${daySaid(to)}. Opening ${money(opening)}, closing ${money(closing)}.`}
      actions={
        <CsvButton
          name={`account-${account.code}-${from}-${to}.csv`}
          header={[
            "date",
            "kind",
            "memo",
            "debit_kes",
            "credit_kes",
            "balance_kes",
          ]}
          rows={rows.map((r) => [
            r.entry_date,
            r.kind,
            r.memo,
            r.debit_kes ? amount(r.debit_kes) : "",
            r.credit_kes ? amount(r.credit_kes) : "",
            amount(r.balance),
          ])}
        />
      }
    >
      <FilterBar params={["book", "code"]}>
        <BookPicker books={books} />
        <FilterSelect
          param="code"
          label="Account"
          options={accounts.map((a) => ({
            value: a.code,
            label: `${a.code} ${a.name}`,
          }))}
        />
      </FilterBar>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Day</TableHead>
            <TableHead>What</TableHead>
            <TableHead className="text-right">Debit</TableHead>
            <TableHead className="text-right">Credit</TableHead>
            <TableHead className="text-right">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell colSpan={4} className="text-ink-3">
              Opening balance
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {money(opening)}
            </TableCell>
          </TableRow>
          {rows.map((r, i) => (
            <TableRow key={`${r.entry_id}${i}`}>
              <TableCell className="text-[13px] whitespace-nowrap">
                {daySaid(r.entry_date)}
              </TableCell>
              <TableCell className="text-[13px]">
                <span className="text-ink-3">{KIND_LABEL[r.kind]}</span>{" "}
                {r.memo}
              </TableCell>
              <TableCell className="text-right text-[13px] tabular-nums">
                {r.debit_kes ? money(r.debit_kes) : ""}
              </TableCell>
              <TableCell className="text-right text-[13px] tabular-nums">
                {r.credit_kes ? money(r.credit_kes) : ""}
              </TableCell>
              <TableCell className="text-right text-[13px] font-semibold tabular-nums">
                {money(r.balance)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}
