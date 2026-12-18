import { describe, expect, it } from "vitest";

import {
  accountLedger,
  balanceSheet,
  incomeStatements,
  toCsv,
  type TrialBalanceRow,
  trialBalanceTotals,
} from "./reports";

const tb = (
  code: string,
  type: TrialBalanceRow["type"],
  side: "debit" | "credit",
  debit: number,
  credit: number,
): TrialBalanceRow => ({
  code,
  name: code,
  type,
  normal_side: side,
  debit_kes: debit,
  credit_kes: credit,
  balance_kes: side === "debit" ? debit - credit : credit - debit,
});

// An own pass of 1,000 (fee 15), a third earned, paid out 500; a school
// pass's 300 share, all unearned.
const rows = [
  tb("1010", "asset", "debit", 500, 0),
  tb("1020", "asset", "debit", 985 + 300, 500),
  tb("2010", "liability", "credit", 333.33, 1300),
  tb("4010", "revenue", "credit", 0, 333.33),
  tb("4090", "revenue", "debit", 0, 0),
  tb("5010", "expense", "debit", 15, 0),
];

describe("ledger reports", () => {
  it("checks the trial balance", () => {
    expect(trialBalanceTotals(rows)).toEqual({
      debit: 2133.33,
      credit: 2133.33,
      balanced: true,
    });
  });

  it("balances the balance sheet with profit to date", () => {
    const sheet = balanceSheet(rows);
    expect(sheet.totalAssets).toBe(1285);
    expect(sheet.totalLiabilities).toBe(966.67);
    expect(sheet.equity).toEqual([
      { code: "", name: "Profit to date (not yet closed)", kes: 318.33 },
    ]);
    expect(sheet.balanced).toBe(true);
  });

  it("reads refunds as negative revenue and fees as expenses", () => {
    const [month] = incomeStatements([
      {
        month: "2026-11-01",
        code: "4010",
        name: "Pass revenue",
        type: "revenue",
        debit_kes: 0,
        credit_kes: 400,
      },
      {
        month: "2026-11-01",
        code: "4090",
        name: "Refunds",
        type: "revenue",
        debit_kes: 100,
        credit_kes: 0,
      },
      {
        month: "2026-11-01",
        code: "5010",
        name: "Fees",
        type: "expense",
        debit_kes: 15,
        credit_kes: 0,
      },
      {
        month: "2026-11-01",
        code: "1020",
        name: "Paystack",
        type: "asset",
        debit_kes: 985,
        credit_kes: 0,
      },
    ]);
    expect(month).toMatchObject({
      totalRevenue: 300,
      totalExpenses: 15,
      profit: 285,
    });
  });

  it("shows an account's ledger newest first, each balance the one after its line", () => {
    // Paystack (1020, debit-normal) opens at 1,000: a sale of 985 on the
    // 1st, a payout of 500 on the 2nd, a sale of 300 on the 3rd.
    const lines = [
      { day: "2026-12-01", debit_kes: 985, credit_kes: 0 },
      { day: "2026-12-02", debit_kes: 0, credit_kes: 500 },
      { day: "2026-12-03", debit_kes: 300.1, credit_kes: 0 },
    ];
    const ledger = accountLedger(1000, "debit", lines);
    expect(ledger.rows.map((r) => [r.day, r.balance])).toEqual([
      ["2026-12-03", 1785.1],
      ["2026-12-02", 1485],
      ["2026-12-01", 1985],
    ]);
    expect(ledger.opening).toBe(1000);
    expect(ledger.closing).toBe(1785.1);
    // The top line's balance is the closing one; below the oldest, the opening.
    expect(ledger.rows[0]?.balance).toBe(ledger.closing);
    // The lines read oldest first are left as they were.
    expect(lines[0]?.day).toBe("2026-12-01");
  });

  it("runs a credit-normal account's balance on its credits", () => {
    const ledger = accountLedger(200, "credit", [
      { debit_kes: 0, credit_kes: 1300 },
      { debit_kes: 333.33, credit_kes: 0 },
    ]);
    expect(ledger.rows.map((r) => r.balance)).toEqual([1166.67, 1500]);
    expect(ledger.closing).toBe(1166.67);
  });

  it("keeps the opening balance as the closing one with no lines", () => {
    expect(accountLedger(42.5, "debit", [])).toEqual({
      opening: 42.5,
      closing: 42.5,
      rows: [],
    });
  });

  it("writes CSV cells safely", () => {
    expect(
      toCsv(
        ["a", "b"],
        [
          ["x,y", "=HYPERLINK(1)"],
          [-5, null],
        ],
      ),
    ).toBe('a,b\n"x,y",\'=HYPERLINK(1)\n-5,\n');
  });
});
