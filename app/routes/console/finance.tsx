/**
 * `/console/finance`: DriveRush's books (owner, 2026-11-28: proper
 * accounting). A frame with its tabs as child routes, each with its own
 * loader; every change (an adjusting entry, a reversal, a month closed or
 * reopened: DriveRush su only) is a modal route over its tab.
 *
 *   Overview     the month's sales, earnings, unearned balance, fees, what
 *                Paystack holds, and what needs someone
 *   Journal      every entry with its lines, filtered in the address
 *   Accounts     one account's ledger with a running balance
 *   Statements   the trial balance, income statement and balance sheet
 *   Payouts      Paystack's payouts, checked against their sales
 *   Months       closing and reopening accounting months
 *
 * Any book can be read: DriveRush's own (the default) or a school's
 * statement (`?book=`). How the money moves: docs/schools/payments.md.
 */
import { Outlet } from "react-router";

import { PageHeader, RouteTabs } from "~/components/console/shell";

export function meta() {
  return [
    { title: "Finance | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export default function ConsoleFinance() {
  return (
    <>
      <PageHeader
        title="Finance"
        description="DriveRush's books, kept on accrual: a pass is earned over its days, every entry balances, nothing is changed after it is posted."
      />
      <RouteTabs
        label="Finance"
        tabs={[
          { label: "Overview", to: "/console/finance", end: true },
          { label: "Journal", to: "/console/finance/journal" },
          { label: "Accounts", to: "/console/finance/accounts" },
          { label: "Statements", to: "/console/finance/statements" },
          { label: "Payouts", to: "/console/finance/payouts" },
          { label: "Months", to: "/console/finance/periods" },
        ]}
      />
      <div className="flex flex-col gap-10 sm:gap-12">
        <Outlet />
      </div>
    </>
  );
}
