/**
 * A school's deal with DriveRush (owner, 2026-12-03), drawn the same on the
 * school's Agreement and Passes pages and the console's Payments tab: its
 * facts at a glance, and every deal the school has had.
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import { Money } from "@workspace/ui/components/ui/money";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";

import type { SchoolDeal } from "~/database/billing/deals";
import {
  daySaid,
  DEAL_STATE_LABEL,
  type DealState,
  dealState,
  keepsSaid,
  kesSaid,
  momentSaid,
  percentSaid,
  totalPercent,
} from "~/lib/payments/deal";

const STATE_BADGE: Record<DealState, "green" | "cyan" | "amber" | "outline"> = {
  "in-force": "green",
  upcoming: "cyan",
  ended: "amber",
  replaced: "outline",
};

export function DealStateBadge({
  deal,
  deals,
}: {
  deal: SchoolDeal;
  deals: readonly SchoolDeal[];
}) {
  const state = dealState(deal, deals);
  return <Badge variant={STATE_BADGE[state]}>{DEAL_STATE_LABEL[state]}</Badge>;
}

/**
 * DriveRush's percentage (with live classes' part, when the deal has them),
 * the lowest price any school may set and the term.
 */
export function DealFacts({
  deal,
  minPriceKes,
}: {
  deal: SchoolDeal;
  minPriceKes: number;
}) {
  return (
    <dl className="m-0 grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-[auto_1fr]">
      <dt className="text-ink-3">DriveRush keeps</dt>
      <dd className="m-0 font-semibold">
        {keepsSaid(deal.driverush_percent, deal.live_percent)}
      </dd>
      <dt className="text-ink-3">Lowest price</dt>
      <dd className="m-0">
        <Money>{kesSaid(minPriceKes)}</Money>
      </dd>
      <dt className="text-ink-3">Runs</dt>
      <dd className="m-0">
        {daySaid(deal.starts_on)} to {daySaid(deal.ends_on)}
      </dd>
    </dl>
  );
}

/** Every deal, newest first, with where each stands. */
export function DealHistory({
  deals,
  staff = false,
}: {
  deals: readonly SchoolDeal[];
  /** Staff also see whether the notice went out. */
  staff?: boolean;
}) {
  if (!deals.length) {
    return (
      <p className="m-0 text-[14px] text-ink-3">
        No deal yet: DriveRush keeps its usual percentage.
      </p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>DriveRush keeps</TableHead>
          <TableHead>From</TableHead>
          <TableHead>To</TableHead>
          <TableHead>Where it stands</TableHead>
          {staff ? <TableHead>Emailed</TableHead> : null}
          <TableHead>Read by the owner</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {deals.map((deal) => (
          <TableRow key={deal.id}>
            <TableCell className="font-semibold">
              {percentSaid(
                totalPercent(deal.driverush_percent, deal.live_percent),
              )}
              {deal.live_percent ? (
                <span className="block text-[12px] font-normal text-ink-3">
                  {percentSaid(deal.live_percent)} live classes
                </span>
              ) : null}
            </TableCell>
            <TableCell>{daySaid(deal.starts_on)}</TableCell>
            <TableCell>{daySaid(deal.ends_on)}</TableCell>
            <TableCell>
              <DealStateBadge deal={deal} deals={deals} />
            </TableCell>
            {staff ? (
              <TableCell>
                {deal.notified_at ? momentSaid(deal.notified_at) : "Not yet"}
              </TableCell>
            ) : null}
            <TableCell>
              {deal.acknowledged_at
                ? momentSaid(deal.acknowledged_at)
                : "Not yet"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
