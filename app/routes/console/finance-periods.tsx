/**
 * `/console/finance/periods`: accounting months. su closes a month that is
 * over (no entry may then be dated inside it) and reopens one with a reason
 * (`periods/:month/:verb`, a modal over this list).
 */
import { data, Link, Outlet } from "react-router";

import { Section } from "~/components/console/shell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { listPeriods } from "~/database/ledger/queries";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { monthSaid, previousMonth, today } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";

import type { Route } from "./+types/finance-periods";

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const f = await financeContext(context, url, consoleGateOf(router));
  const { headers, supabase } = f.context;
  if (!f.gate.ok) return data(GATED, { headers });
  const periods = await listPeriods(supabase);
  // The last twelve months that are over, closed or not.
  const months: string[] = [];
  let m = previousMonth(today().slice(0, 7));
  for (let i = 0; i < 12; i++) {
    months.push(`${m}-01`);
    m = previousMonth(m);
  }
  return data(
    {
      su: f.gate.su,
      rows: months.map((month) => ({
        month,
        period: periods.find((p) => p.month === month) ?? null,
      })),
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function FinancePeriods({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  const { su, rows } = loaderData;
  return (
    <Section
      title="Months"
      description="Close a month once its figures are final: nothing can then be dated inside it. A late correction goes in the open month."
    >
      <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
        {rows.map(({ month, period }) => {
          const closed = Boolean(period?.closed_at);
          return (
            <li
              key={month}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
            >
              <span className="flex flex-col">
                <span className="font-semibold">{monthSaid(month)}</span>
                <span className="text-[13px] text-ink-3">
                  {closed
                    ? `Closed: ${period?.close_reason ?? ""}`
                    : period?.reopened_at
                      ? `Reopened: ${period.reopen_reason ?? ""}`
                      : "Open"}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <Badge variant={closed ? "ink" : "outline"}>
                  {closed ? "Closed" : "Open"}
                </Badge>
                {su ? (
                  <Button
                    asChild
                    size="sm"
                    variant={closed ? "ghost" : "paper"}
                  >
                    <Link
                      to={`/console/finance/periods/${month.slice(0, 7)}/${closed ? "reopen" : "close"}`}
                      preventScrollReset
                    >
                      {closed ? "Reopen" : "Close"}
                    </Link>
                  </Button>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
      <Outlet />
    </Section>
  );
}
