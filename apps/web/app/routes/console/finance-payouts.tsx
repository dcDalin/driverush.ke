/**
 * `/console/finance/payouts`: Paystack's payouts to DriveRush's bank and to
 * each school's, imported each night. Each is checked against the sales it
 * pays out (when Paystack lists them): a payout that does not match is
 * marked for someone to look at.
 *
 * An older Paystack business's payouts are not imported (the key is the
 * current business's): its payments still waiting for one are listed here,
 * and su records each payout from that business's dashboard
 * (`payouts/record`, owner 2026-12-15) until the list is empty.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import { SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import { amount, money } from "@workspace/ui/lib/money";
import { data, Link, Outlet, useLocation } from "react-router";

import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FlowAmount, FlowMark } from "~/components/ledger/flow";
import { CsvButton } from "~/components/ledger/ledger-views";
import {
  countSettlements,
  listOlderPayoutsDue,
  listSettlements,
  type OlderPayoutDue,
  type Settlement,
} from "~/database/ledger/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { daySaid, today } from "~/lib/ledger/dates";
import { financeContext } from "~/lib/ledger/load.server";
import { stream } from "~/lib/stream";

import type { Route } from "./+types/finance-payouts";

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const f = await financeContext(context, url, consoleGateOf(router));
  const { headers, supabase } = f.context;
  if (!f.gate.ok) return data(GATED, { headers });
  // How many there are holds the page (a count); the payouts stream in
  // behind that many rows (owner, 2026-12-05).
  const payouts = stream(listSettlements(supabase));
  const [count, olderDue] = await Promise.all([
    countSettlements(supabase),
    listOlderPayoutsDue(supabase),
  ]);
  return data({ payouts, count, olderDue, su: f.gate.su }, { headers });
}

/** A waiting payout: a school's, matching its sales. */
const standIn = (i: number): Settlement => ({
  id: String(i),
  paystack_id: "0000000",
  school_id: String(i),
  school: "Some Driving Academy",
  amount_kes: 10000,
  fees_kes: 0,
  expected_kes: 10000,
  settled_on: "2026-12-01",
  status: "success",
  posted: true,
});

export default function FinancePayouts({ loaderData }: Route.ComponentProps) {
  const { search } = useLocation();
  if ("gated" in loaderData) return null;
  const { payouts, count, olderDue, su } = loaderData;
  const csv = (rows: Settlement[]) => (
    <CsvButton
      name="paystack-payouts.csv"
      header={[
        "settled_on",
        "to",
        "paystack_id",
        "amount_kes",
        "fees_kes",
        "expected_kes",
        "status",
      ]}
      rows={rows.map((p) => [
        p.settled_on,
        p.school ?? "DriveRush",
        p.paystack_id,
        amount(p.amount_kes),
        amount(p.fees_kes),
        p.expected_kes === null ? "" : amount(p.expected_kes),
        p.status,
      ])}
    />
  );
  return (
    <>
      {olderDue.length > 0 || su ? (
        <OlderBusiness
          due={olderDue}
          recordTo={su ? `/console/finance/payouts/record${search}` : null}
        />
      ) : null}
      <Section
        title="Payouts"
        description="What Paystack paid to each bank. Schools are paid by Paystack directly: DriveRush never holds a school's money."
        actions={
          <Streamed resolve={payouts} fallback={csv([])} error={null}>
            {(rows) => csv(rows)}
          </Streamed>
        }
      >
        <Streamed
          resolve={payouts}
          fallback={
            <SkeletonGhost label="Reading the payouts">
              <Payouts
                payouts={Array.from({ length: count }, (_, i) => standIn(i))}
              />
            </SkeletonGhost>
          }
        >
          {(rows) => <Payouts payouts={rows} />}
        </Streamed>
      </Section>
      <Outlet />
    </>
  );
}

/**
 * The older business's payments no payout in the books has paid yet: what
 * to copy from its dashboard. Empty, the books agree with it.
 */
function OlderBusiness({
  due,
  recordTo,
}: {
  due: OlderPayoutDue[];
  recordTo: string | null;
}) {
  const total = due.reduce((sum, d) => sum + d.due_kes, 0);
  return (
    <Section
      title="Earlier Paystack business"
      description={
        due.length
          ? "Its payouts are not imported: copy each from its dashboard (Payouts, then the payout's transactions) until this list is empty."
          : "Every payment the earlier business took is paid out in the books."
      }
      actions={
        recordTo ? (
          <Button asChild size="sm" variant="rush">
            <Link to={recordTo} preventScrollReset>
              Record an older payout
            </Link>
          </Button>
        ) : null
      }
    >
      {due.length ? (
        <>
          <p className="m-0 mb-3 text-[13px] text-ink-2">
            {due.length} {due.length === 1 ? "share" : "shares"} waiting,{" "}
            <Money>{money(total)}</Money> in all.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Paid</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Their share</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {due.map((d) => (
                <TableRow key={`${d.payee}-${d.reference}`}>
                  <TableCell className="text-[13px] whitespace-nowrap">
                    {daySaid(today(Date.parse(d.paid_at)))}
                  </TableCell>
                  <TableCell className="text-[13px]">
                    <span className="inline-flex items-center gap-2">
                      <FlowMark flow="out" size={22} />
                      {d.school ?? "DriveRush"}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-[12.5px]">
                    {d.reference}
                  </TableCell>
                  <TableCell className="text-right text-[13px]">
                    <FlowAmount flow="in" kes={d.due_kes} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      ) : null}
    </Section>
  );
}

function Payouts({ payouts }: { payouts: Settlement[] }) {
  return payouts.length === 0 ? (
    <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
      No payouts yet. The nightly job brings in Paystack's.
    </p>
  ) : (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Day</TableHead>
          <TableHead>To</TableHead>
          <TableHead className="text-right">Paid</TableHead>
          <TableHead>Check</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {payouts.map((p) => {
          const off =
            p.expected_kes !== null &&
            Math.abs(p.expected_kes - p.amount_kes) >= 0.01;
          return (
            <TableRow key={p.id}>
              <TableCell className="text-[13px] whitespace-nowrap">
                {daySaid(p.settled_on)}
              </TableCell>
              <TableCell className="text-[13px]">
                {p.school ?? "DriveRush"}
              </TableCell>
              <TableCell className="text-right text-[13px] tabular-nums">
                <Money>{money(p.amount_kes)}</Money>
              </TableCell>
              <TableCell className="text-[13px]">
                {p.status !== "success" ? (
                  <Badge variant="outline">{p.status}</Badge>
                ) : off ? (
                  <Badge variant="amber">
                    Expected <Money>{money(p.expected_kes ?? 0)}</Money>
                  </Badge>
                ) : (
                  <Badge variant="green">Matches its sales</Badge>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
