import { describe, expect, it } from "vitest";

import {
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
