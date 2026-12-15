/**
 * Financial statements from a book's trial balance and monthly movements
 * (`ledger_trial_balance`, `ledger_monthly`), in plain functions so they are
 * tested on their own. Accounts follow the chart (supabase/schemas/ledger):
 *
 *   1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx revenue (4090 is a
 *   contra-revenue: refunds), 5xxx expenses.
 *
 * Balances are on each account's normal side, so every figure here is
 * positive when the account holds what its name says.
 */
export type TrialBalanceRow = {
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "revenue" | "expense";
  normal_side: "debit" | "credit";
  debit_kes: number;
  credit_kes: number;
  balance_kes: number;
};

export type MonthlyRow = {
  month: string;
  code: string;
  name: string;
  type: TrialBalanceRow["type"];
  debit_kes: number;
  credit_kes: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Debits equal credits across the book (the first check of any ledger). */
export function trialBalanceTotals(rows: TrialBalanceRow[]) {
  const debit = round(rows.reduce((t, r) => t + Number(r.debit_kes), 0));
  const credit = round(rows.reduce((t, r) => t + Number(r.credit_kes), 0));
  return { debit, credit, balanced: debit === credit };
}

/** What a revenue or expense line adds to profit, signed. */
function profitEffect(row: {
  type: string;
  code: string;
  debit_kes: number;
  credit_kes: number;
}) {
  const net = Number(row.credit_kes) - Number(row.debit_kes);
  if (row.type === "revenue") return net; // a contra (4090) is debits: negative
  if (row.type === "expense") return net; // expenses are debits: negative
  return 0;
}

export type IncomeStatement = {
  month: string;
  revenue: { code: string; name: string; kes: number }[];
  expenses: { code: string; name: string; kes: number }[];
  totalRevenue: number;
  totalExpenses: number;
  profit: number;
};

/** The income statement per month: revenue less refunds, less expenses. */
export function incomeStatements(rows: MonthlyRow[]): IncomeStatement[] {
  const months = [...new Set(rows.map((r) => r.month))].sort();
  return months.map((month) => {
    const here = rows.filter(
      (r) =>
        r.month === month && (r.type === "revenue" || r.type === "expense"),
    );
    const revenue = here
      .filter((r) => r.type === "revenue")
      .map((r) => ({
        code: r.code,
        name: r.name,
        kes: round(profitEffect(r)),
      }));
    const expenses = here
      .filter((r) => r.type === "expense")
      .map((r) => ({
        code: r.code,
        name: r.name,
        kes: round(-profitEffect(r)),
      }));
    const totalRevenue = round(revenue.reduce((t, r) => t + r.kes, 0));
    const totalExpenses = round(expenses.reduce((t, r) => t + r.kes, 0));
    return {
      month,
      revenue,
      expenses,
      totalRevenue,
      totalExpenses,
      profit: round(totalRevenue - totalExpenses),
    };
  });
}

export type BalanceSheet = {
  assets: { code: string; name: string; kes: number }[];
  liabilities: { code: string; name: string; kes: number }[];
  equity: { code: string; name: string; kes: number }[];
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  /** Assets = liabilities + equity (profit to date counted in equity). */
  balanced: boolean;
};

/** The balance sheet on a date; profit not yet closed into retained earnings shows as its own equity line. */
export function balanceSheet(rows: TrialBalanceRow[]): BalanceSheet {
  const pick = (type: TrialBalanceRow["type"]) =>
    rows
      .filter((r) => r.type === type && Number(r.balance_kes) !== 0)
      .map((r) => ({
        code: r.code,
        name: r.name,
        kes: round(Number(r.balance_kes)),
      }));
  const profit = round(
    rows
      .filter((r) => r.type === "revenue" || r.type === "expense")
      .reduce((t, r) => t + profitEffect(r), 0),
  );
  const assets = pick("asset");
  const liabilities = pick("liability");
  const equity = [
    ...pick("equity"),
    ...(profit !== 0
      ? [{ code: "", name: "Profit to date (not yet closed)", kes: profit }]
      : []),
  ];
  const totalAssets = round(assets.reduce((t, r) => t + r.kes, 0));
  const totalLiabilities = round(liabilities.reduce((t, r) => t + r.kes, 0));
  const totalEquity = round(equity.reduce((t, r) => t + r.kes, 0));
  return {
    assets,
    liabilities,
    equity,
    totalAssets,
    totalLiabilities,
    totalEquity,
    balanced: totalAssets === round(totalLiabilities + totalEquity),
  };
}

/** An account's ledger: its opening balance, each line with the balance after it, and its closing balance. */
export type AccountLedger<L> = {
  opening: number;
  closing: number;
  /** Newest first; each line's `balance` is the account's balance after it. */
  rows: (L & { balance: number })[];
};

/**
 * One account's ledger from its opening balance (on its normal side) and its
 * lines oldest first: the running balance is added up oldest first, then the
 * lines are turned round so the newest is at the top (owner, 2026-12-15:
 * money lists are newest first). The top line's balance is the closing one;
 * the opening balance sits below the oldest.
 */
export function accountLedger<
  L extends { debit_kes: number; credit_kes: number },
>(
  opening: number,
  normalSide: TrialBalanceRow["normal_side"],
  linesOldestFirst: readonly L[],
): AccountLedger<L> {
  let running = opening;
  const rows = linesOldestFirst.map((l) => {
    running +=
      normalSide === "debit"
        ? l.debit_kes - l.credit_kes
        : l.credit_kes - l.debit_kes;
    return { ...l, balance: round(running) };
  });
  return { opening, closing: round(running), rows: rows.reverse() };
}

/** A CSV file's text: a header row, then rows; quotes where a cell needs them. */
export function toCsv(header: string[], rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => {
    const text = v === null ? "" : String(v);
    // A leading = + - @ would run as a formula in a spreadsheet.
    const safe =
      /^[=+\-@]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `${[header, ...rows].map((r) => r.map(cell).join(",")).join("\n")}\n`;
}
