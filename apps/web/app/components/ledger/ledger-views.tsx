/**
 * The ledger as people read it, shared by the console's Finance tabs and a
 * school's Money page: a book picker, the journal (each entry with its
 * debit and credit lines), the trial balance, the income statement, the
 * balance sheet, and a CSV button for each. Amounts are KES with cents
 * where there are some (`money`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { DownloadIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import { amount, money } from "@workspace/ui/lib/money";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { FilterSelect } from "~/components/list/filter-select";
import type { JournalEntry, LedgerBook } from "~/database/ledger/queries";
import { downloadCsv } from "~/lib/ledger/csv";
import { daySaid, monthSaid } from "~/lib/ledger/dates";
import {
  type BalanceSheet,
  type IncomeStatement,
  toCsv,
  type TrialBalanceRow,
  trialBalanceTotals,
} from "~/lib/ledger/reports";

export const KIND_LABEL: Record<JournalEntry["kind"], string> = {
  sale: "Sale",
  recognition: "Earned",
  payout: "Payout",
  refund: "Refund",
  chargeback: "Chargeback",
  adjustment: "Adjustment",
  reversal: "Reversal",
};

const KIND_BADGE: Record<
  JournalEntry["kind"],
  "outline" | "green" | "blue" | "amber" | "rush" | "ink"
> = {
  sale: "green",
  recognition: "outline",
  payout: "blue",
  refund: "amber",
  chargeback: "rush",
  adjustment: "ink",
  reversal: "amber",
};

/** Which book a tab is about (`?book=`); `all` adds "Every book". */
export function BookPicker({
  books,
  all = false,
}: {
  books: readonly LedgerBook[];
  all?: boolean;
}) {
  if (books.length <= 1 && !all) return null;
  return (
    <FilterSelect
      param="book"
      label="Book"
      className="sm:w-72"
      options={[
        ...books.map((b) => ({
          value: b.id,
          label: b.school_id
            ? `${b.name} (school statement)`
            : `${b.name} (our books)`,
        })),
        ...(all ? [{ value: "all", label: "Every book" }] : []),
      ]}
    />
  );
}

/** A CSV of what the table shows. */
export function CsvButton({
  name,
  header,
  rows,
}: {
  name: string;
  header: string[];
  rows: (string | number | null)[][];
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="paper"
      disabled={rows.length === 0}
      onClick={() => downloadCsv(name, toCsv(header, rows))}
    >
      <Icon icon={DownloadIcon} size={16} />
      CSV
    </Button>
  );
}

/** A figure's place while it is read: typical text, unseen. */
const WAITING =
  "dr-skeleton rounded-full bg-line box-decoration-clone text-transparent";

const Amount = ({ kes, strong }: { kes: number; strong?: boolean }) => (
  <span className={cn("tabular-nums", strong && "font-semibold")}>
    {kes ? <Money>{money(kes)}</Money> : ""}
  </span>
);

/** The journal: each entry, then its lines, debits first. */
export function JournalList({
  entries,
  showBook = false,
  reverseTo,
}: {
  entries: JournalEntry[];
  showBook?: boolean;
  /** su: where "Reverse" opens for an entry (none for others). */
  reverseTo?: (entry: JournalEntry) => string | null;
}) {
  if (entries.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
        No entries here yet. Every sale, payout and night's earnings posts one.
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-4 p-0">
      {entries.map((entry) => {
        const reverse = reverseTo?.(entry) ?? null;
        return (
          <li
            key={entry.id}
            // Its lines are a flat table inside the entry's card.
            className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)] [&_[data-slot=table-container]]:rounded-none! [&_[data-slot=table-container]]:border-0! [&_[data-slot=table-container]]:shadow-none!"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-5 py-3">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge variant={KIND_BADGE[entry.kind]}>
                  {KIND_LABEL[entry.kind]}
                </Badge>
                <span className="text-[13px] text-ink-3">
                  {daySaid(entry.entry_date)}
                </span>
                <span className="min-w-0 text-[14px] font-semibold">
                  {entry.memo}
                </span>
                {showBook ? (
                  <span className="text-[13px] text-ink-3">· {entry.book}</span>
                ) : null}
              </span>
              {reverse ? (
                <Button asChild size="sm" variant="ghost">
                  <Link to={reverse} preventScrollReset>
                    Reverse
                  </Link>
                </Button>
              ) : null}
            </div>
            <Table>
              <TableHeader className="sr-only">
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entry.lines.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell
                      className={cn(
                        "py-1.5 text-[13px]",
                        line.credit_kes > 0 && "pl-8",
                      )}
                    >
                      <span className="text-ink-3 tabular-nums">
                        {line.code}
                      </span>{" "}
                      {line.account}
                    </TableCell>
                    <TableCell className="py-1.5 text-right text-[13px]">
                      <Amount kes={line.debit_kes} />
                    </TableCell>
                    <TableCell className="py-1.5 text-right text-[13px]">
                      <Amount kes={line.credit_kes} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </li>
        );
      })}
    </ul>
  );
}

export function journalCsv(entries: JournalEntry[]) {
  return {
    header: [
      "date",
      "kind",
      "memo",
      "book",
      "account",
      "debit_kes",
      "credit_kes",
      "entry_id",
    ],
    rows: entries.flatMap((e) =>
      e.lines.map((l) => [
        e.entry_date,
        e.kind,
        e.memo,
        e.book,
        `${l.code} ${l.account}`,
        l.debit_kes ? amount(l.debit_kes) : "",
        l.credit_kes ? amount(l.credit_kes) : "",
        e.id,
      ]),
    ),
  };
}

/** The trial balance: every account's debits, credits and balance, and the check. */
export function TrialBalanceTable({
  rows,
  accountTo,
  waiting = false,
}: {
  rows: TrialBalanceRow[];
  accountTo?: (code: string) => string;
  /**
   * The figures are still being read (owner, 2026-12-05): the accounts are
   * drawn for real from the chart, each figure and the check a bar.
   */
  waiting?: boolean;
}) {
  const totals = trialBalanceTotals(rows);
  const figure = (kes: number, strong?: boolean) =>
    waiting ? (
      // Most accounts' figures are short or blank: a short bar, so the
      // names wrap as they will.
      <span className={cn(WAITING, "font-money")}>KES 1,000</span>
    ) : (
      <Amount kes={kes} strong={strong} />
    );
  return (
    <div className="flex flex-col gap-2">
      <Badge
        variant={totals.balanced ? "green" : "rush"}
        className={cn(
          "self-start",
          waiting && "dr-skeleton border-transparent bg-line text-transparent",
        )}
      >
        {totals.balanced
          ? "Debits equal credits"
          : "Out of balance: tell DriveRush tech"}
      </Badge>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Account</TableHead>
            <TableHead className="text-right">Debits</TableHead>
            <TableHead className="text-right">Credits</TableHead>
            <TableHead className="text-right">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.code}>
              <TableCell className="text-[13px]">
                {accountTo ? (
                  <Link
                    to={accountTo(r.code)}
                    className="underline-offset-2 hover:underline"
                  >
                    <span className="text-ink-3 tabular-nums">{r.code}</span>{" "}
                    {r.name}
                  </Link>
                ) : (
                  <>
                    <span className="text-ink-3 tabular-nums">{r.code}</span>{" "}
                    {r.name}
                  </>
                )}
              </TableCell>
              <TableCell className="text-right text-[13px]">
                {figure(r.debit_kes)}
              </TableCell>
              <TableCell className="text-right text-[13px]">
                {figure(r.credit_kes)}
              </TableCell>
              <TableCell className="text-right text-[13px]">
                {figure(r.balance_kes, true)}
              </TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell className="font-semibold">Total</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">
              {waiting ? (
                <span className={cn(WAITING, "font-money")}>KES 100,000</span>
              ) : (
                <Money>{money(totals.debit)}</Money>
              )}
            </TableCell>
            <TableCell className="text-right font-semibold tabular-nums">
              {waiting ? (
                <span className={cn(WAITING, "font-money")}>KES 100,000</span>
              ) : (
                <Money>{money(totals.credit)}</Money>
              )}
            </TableCell>
            <TableCell />
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

function Lines({
  rows,
}: {
  rows: { code: string; name: string; kes: number }[];
}) {
  return (
    <>
      {rows.map((r) => (
        <div
          key={`${r.code}${r.name}`}
          className="flex justify-between gap-3 py-1 text-[14px]"
        >
          <span>
            {r.code ? (
              <span className="text-ink-3 tabular-nums">{r.code} </span>
            ) : null}
            {r.name}
          </span>
          <span className="tabular-nums">
            <Money>{money(r.kes)}</Money>
          </span>
        </div>
      ))}
    </>
  );
}

function Total({ label, kes }: { label: string; kes: number }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-1.5 text-[14px] font-semibold">
      <span>{label}</span>
      <span className="tabular-nums">
        <Money>{money(kes)}</Money>
      </span>
    </div>
  );
}

/** One month's income statement: revenue (less refunds), expenses, profit. */
export function IncomeStatementView({
  statement,
}: {
  statement: IncomeStatement;
}) {
  return (
    <div className="flex flex-col rounded-3xl border border-line bg-surface px-5 py-4 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      <h3 className="m-0 pb-1 text-[15px] font-semibold">
        {monthSaid(statement.month)}
      </h3>
      <Lines rows={statement.revenue} />
      <Total label="Revenue" kes={statement.totalRevenue} />
      <Lines rows={statement.expenses} />
      <Total label="Expenses" kes={statement.totalExpenses} />
      <Total label="Profit" kes={statement.profit} />
    </div>
  );
}

/** The balance sheet on a date: assets = liabilities + equity. */
export function BalanceSheetView({
  sheet,
  asOf,
}: {
  sheet: BalanceSheet;
  asOf: string;
}) {
  return (
    <div className="flex flex-col rounded-3xl border border-line bg-surface px-5 py-4 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      <h3 className="m-0 flex items-center justify-between gap-2 pb-1 text-[15px] font-semibold">
        On {daySaid(asOf)}
        <Badge variant={sheet.balanced ? "green" : "rush"}>
          {sheet.balanced ? "Balances" : "Does not balance"}
        </Badge>
      </h3>
      <Lines rows={sheet.assets} />
      <Total label="Assets" kes={sheet.totalAssets} />
      <Lines rows={sheet.liabilities} />
      <Total label="Liabilities" kes={sheet.totalLiabilities} />
      <Lines rows={sheet.equity} />
      <Total label="Equity" kes={sheet.totalEquity} />
    </div>
  );
}
