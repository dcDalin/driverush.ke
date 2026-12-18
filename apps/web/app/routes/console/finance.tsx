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
 *
 * Above every tab, always (owner, 2026-12-17): the book's "Paid to our
 * bank so far" and "Paystack owes us now" (`money_now`), today's whatever
 * month or tab is shown; a school's when `?book=` is one.
 */
import { data, Outlet, useSearchParams } from "react-router";

import { PageHeader, RouteTabs } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  MoneyNowGhost,
  MoneyNowTiles,
  type MoneyNowWho,
} from "~/components/ledger/money-now";
import { listBooks } from "~/database/ledger/queries";
import { getMoneyNow } from "~/database/ledger/statements";
import type { TypedSupabaseClient } from "~/database/types";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/finance";

/** The book `?book=` names (DriveRush's by default) and its money today. */
async function readNow(supabase: TypedSupabaseClient, asked: string | null) {
  const books = await listBooks(supabase);
  const book =
    books.find((b) => b.id === asked) ??
    books.find((b) => b.school_id === null) ??
    null;
  const schoolId = book?.school_id ?? null;
  const who: MoneyNowWho =
    book && schoolId
      ? { kind: "school-for-staff", name: book.name }
      : { kind: "driverush" };
  return { who, now: await getMoneyNow(supabase, schoolId) };
}

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  if (!consoleGateOf(router).ok) return data(GATED, { headers });
  // The tabs hold the page; today's figures stream in above them.
  return data(
    { now: stream(readNow(supabase, url.searchParams.get("book"))) },
    { headers },
  );
}

export function meta() {
  return [
    { title: "Finance | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export default function ConsoleFinance({ loaderData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  // The words while the figures are read: a school's book says so after.
  const reading: MoneyNowWho = params.get("book")
    ? { kind: "school-for-staff", name: "the school" }
    : { kind: "driverush" };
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
        {"gated" in loaderData ? null : (
          <Streamed
            resolve={loaderData.now}
            fallback={<MoneyNowGhost who={reading} />}
          >
            {(r) => <MoneyNowTiles who={r.who} now={r.now} />}
          </Streamed>
        )}
        <Outlet />
      </div>
    </>
  );
}
