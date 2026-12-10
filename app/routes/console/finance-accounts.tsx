/**
 * `/console/finance/accounts`: one account's ledger (`?book=&code=`) between
 * two days (`?from=&to=`, this month by default): the opening balance, each
 * line with its running balance, and the closing balance.
 */
import { data } from "react-router";

import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  BookPicker,
  CsvButton,
  KIND_LABEL,
} from "~/components/ledger/ledger-views";
import { FilterBar } from "~/components/list/filter-bar";
import { FilterSelect } from "~/components/list/filter-select";
import { Money } from "~/components/ui/money";
import { SkeletonGhost } from "~/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  type AccountLine,
  countAccountLines,
  getStatementShape,
  getTrialBalance,
  listAccountLines,
} from "~/database/ledger/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { dayParam, daySaid, monthRange, today } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import { amount, money } from "~/lib/money";
import { stream } from "~/lib/stream";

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
  // The chart (the account picker and the account's name) and how many
  // lines the period holds come first, two small reads; the balances and
  // the lines stream in behind rows of their own number (owner, 2026-12-05).
  const book = f.book;
  const shape = await getStatementShape(supabase, book.id);
  const code =
    shape.accounts.find((a) => a.code === url.searchParams.get("code"))?.code ??
    shape.accounts[0]?.code ??
    "1020";
  const name = shape.accounts.find((a) => a.code === code)?.name ?? code;
  const read = stream(
    Promise.all([
      getTrialBalance(supabase, book.id, dayBefore(from)),
      listAccountLines(supabase, book.id, code, from, to),
    ]).then(([accounts, lines]) => {
      const account = accounts.find((a) => a.code === code);
      let running = account?.balance_kes ?? 0;
      const debitNormal = account?.normal_side === "debit";
      const rows = lines.map((l) => {
        running += debitNormal
          ? l.debit_kes - l.credit_kes
          : l.credit_kes - l.debit_kes;
        return { ...l, balance: Math.round(running * 100) / 100 };
      });
      return {
        opening: account?.balance_kes ?? 0,
        closing: Math.round(running * 100) / 100,
        rows,
      };
    }),
  );
  const lineCount = await countAccountLines(supabase, book.id, code, from, to);
  return data(
    {
      empty: false as const,
      books: f.books,
      accounts: shape.accounts.map((a) => ({ code: a.code, name: a.name })),
      account: { code, name },
      from,
      to,
      lineCount,
      read,
    },
    { headers },
  );
}

type Ledger = {
  opening: number;
  closing: number;
  rows: (AccountLine & { balance: number })[];
};

/** A waiting line: a typical day, kind, memo and figures. */
const standInLine = (i: number): Ledger["rows"][number] => ({
  entry_id: String(i),
  entry_date: "2026-12-01",
  kind: "sale",
  // The usual memo's length: most lines are a school pass's fee.
  memo: "Platform fee on a Some Driving Academy pass, KES 300",
  debit_kes: 1200,
  credit_kes: 0,
  payment_id: null,
  branch_id: null,
  balance: 102947,
});

/** Typical text, unseen, so a waiting figure sits as the real one will. */
const BAR =
  "dr-skeleton rounded-full bg-line box-decoration-clone text-transparent";

export default function FinanceAccounts({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  if (loaderData.empty) return <p className="text-ink-3">No books yet.</p>;
  const { books, accounts, account, from, to, lineCount, read } = loaderData;
  const csv = (rows: Ledger["rows"]) => (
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
  );
  return (
    <Section
      title={`${account.code} ${account.name}`}
      description={
        <>
          {daySaid(from)} to {daySaid(to)}.{" "}
          <Streamed
            resolve={read}
            fallback={
              <span className={BAR}>
                Opening KES 40,327.54, closing KES 102,947.
              </span>
            }
            error={null}
          >
            {(r) => (
              <>
                Opening <Money>{money(r.opening)}</Money>, closing{" "}
                <Money>{money(r.closing)}</Money>.
              </>
            )}
          </Streamed>
        </>
      }
      actions={
        <Streamed resolve={read} fallback={csv([])} error={null}>
          {(r) => csv(r.rows)}
        </Streamed>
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
      <Streamed
        resolve={read}
        fallback={
          <SkeletonGhost label="Reading the account">
            <AccountLines
              ledger={{
                opening: 40327.54,
                closing: 102947,
                rows: Array.from({ length: lineCount }, (_, i) =>
                  standInLine(i),
                ),
              }}
            />
          </SkeletonGhost>
        }
      >
        {(r) => <AccountLines ledger={r} />}
      </Streamed>
    </Section>
  );
}

/** The opening balance, then each line with its running balance. */
function AccountLines({ ledger }: { ledger: Ledger }) {
  return (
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
            <Money>{money(ledger.opening)}</Money>
          </TableCell>
        </TableRow>
        {ledger.rows.map((r, i) => (
          <TableRow key={`${r.entry_id}${i}`}>
            <TableCell className="text-[13px] whitespace-nowrap">
              {daySaid(r.entry_date)}
            </TableCell>
            <TableCell className="text-[13px]">
              <span className="text-ink-3">{KIND_LABEL[r.kind]}</span> {r.memo}
            </TableCell>
            <TableCell className="text-right text-[13px] tabular-nums">
              {r.debit_kes ? <Money>{money(r.debit_kes)}</Money> : ""}
            </TableCell>
            <TableCell className="text-right text-[13px] tabular-nums">
              {r.credit_kes ? <Money>{money(r.credit_kes)}</Money> : ""}
            </TableCell>
            <TableCell className="text-right text-[13px] font-semibold tabular-nums">
              <Money>{money(r.balance)}</Money>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
