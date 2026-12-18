/**
 * A school's live classes on its console Payments tab (owner, 2026-12-18;
 * docs/live/economics.md): whether they run, are waiting for the owner's yes
 * or are paused (and why), the live percentage and what DriveRush keeps in
 * all, what that is at the school's price, since when (and its first month),
 * its active students and this week's and next week's class-hours. "Switch
 * on" (or "Change percentage") and "Switch off" are modal routes
 * (`payments/live`, `payments/live-off`); "Switch on" is off, with the
 * reason, while something blocks it. Read from `school_live_status` by the
 * frame.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { LiveIcon } from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/ui/card";
import { Money } from "@workspace/ui/components/ui/money";
import { Link } from "react-router";

import type { SchoolLiveStatus } from "~/database/live/deal";
import { hoursSaid } from "~/lib/live/allowance";
import {
  LIVE_STANDING_BADGE,
  LIVE_STANDING_LABEL,
  livePauseSaid,
  liveStanding,
  liveSwitchBlock,
} from "~/lib/live/status-words";
import { daySaidAt } from "~/lib/payments/bank-rules";
import {
  cutOf,
  daySaid,
  keepsSaid,
  kenyaToday,
  kesSaid,
} from "~/lib/payments/deal";

/** What the card and its modals read: the generated type, with its nulls. */
export type LiveStatus = {
  [K in keyof SchoolLiveStatus]: SchoolLiveStatus[K] | null;
};

export function SchoolLiveCard({
  live,
  to,
}: {
  live: LiveStatus | null;
  /** A page under the school (`payments/live`), with the list's search. */
  to: (page: string) => string;
}) {
  if (!live) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Icon icon={LiveIcon} size={18} />
            Live classes
          </CardTitle>
          <CardDescription>
            Could not read where live classes stand. Reload the page.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }
  const standing = liveStanding(live);
  const off = standing === "off";
  const block = off ? liveSwitchBlock(live) : null;
  const paused =
    standing === "paused" ? livePauseSaid(live.paused, "staff") : null;
  const deal = live.deal_percent ?? 0;
  const livePercent = live.live_percent;
  const price = live.price_kes;
  const today = kenyaToday();
  const firstMonth =
    live.first_month_until && live.first_month_until > today
      ? live.first_month_until
      : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <Icon icon={LiveIcon} size={18} />
          Live classes
          <Badge variant={LIVE_STANDING_BADGE[standing]}>
            {LIVE_STANDING_LABEL[standing]}
          </Badge>
        </CardTitle>
        <CardDescription>
          Live classes on live.driverush.ke for the school's students. DriveRush
          keeps a live percentage more of each pass, which pays for the hours.
          Switching on or off is a new deal from today: the owner is emailed the
          agreement, and live classes start once they accept it. Paystack's
          split follows by itself.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {standing === "waiting" ? (
          <Alert>
            <AlertBody>
              <AlertTitle>Waiting for the owner</AlertTitle>
              <AlertDescription>
                The deal with live classes is not accepted yet. Until the owner
                accepts it on their dashboard, there are no classes and the
                school takes no new students.
              </AlertDescription>
            </AlertBody>
          </Alert>
        ) : null}
        {paused ? (
          <Alert>
            <AlertBody>
              <AlertTitle>Paused</AlertTitle>
              <AlertDescription>
                {paused} They start again by themselves once it is put right.
              </AlertDescription>
            </AlertBody>
          </Alert>
        ) : null}
        <dl className="m-0 grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-[auto_1fr]">
          <dt className="text-ink-3">Live percentage</dt>
          <dd className="m-0 font-semibold">
            {livePercent != null
              ? `${livePercent}%`
              : `None (switching on starts at ${live.default_live_percent ?? 10}%)`}
          </dd>
          <dt className="text-ink-3">DriveRush keeps</dt>
          <dd className="m-0">{keepsSaid(deal, livePercent)}</dd>
          {price != null ? (
            <>
              <dt className="text-ink-3">At its price</dt>
              <dd className="m-0">
                Of <Money>{kesSaid(price)}</Money>:{" "}
                <Money>{kesSaid(cutOf(price, deal))}</Money> for the deal
                {livePercent != null ? (
                  <>
                    {" "}
                    and{" "}
                    <Money>
                      {kesSaid(
                        live.live_share_kes ?? cutOf(price, livePercent),
                      )}
                    </Money>{" "}
                    for live classes
                  </>
                ) : null}
              </dd>
            </>
          ) : null}
          {live.live_since ? (
            <>
              <dt className="text-ink-3">Live since</dt>
              <dd className="m-0">
                {daySaid(live.live_since)}
                {firstMonth
                  ? `; first month until ${daySaid(firstMonth)} (every running pass counts, DriveRush pays)`
                  : ""}
              </dd>
            </>
          ) : null}
          {live.locked_until ? (
            <>
              <dt className="text-ink-3">Owner's lock</dt>
              <dd className="m-0" data-testid="live-locked">
                The owner cannot switch them off until{" "}
                {daySaidAt(live.locked_until)}; you can.
              </dd>
            </>
          ) : null}
          <dt className="text-ink-3">Active students</dt>
          <dd className="m-0">{live.active_students ?? 0}</dd>
          <dt className="text-ink-3">Class-hours</dt>
          <dd className="m-0">
            {off
              ? "None while off"
              : `${hoursSaid(live.class_hours_shown ?? 0)} this week, ${hoursSaid(
                  live.next_week_class_hours_shown ?? 0,
                )} next week so far`}
          </dd>
        </dl>
        {block ? (
          <p className="m-0 text-[14px] text-ink-2">
            <span className="font-semibold text-ink">
              Cannot be switched on:
            </span>{" "}
            {block}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {off ? (
            block ? (
              <Button size="sm" variant="paper" disabled>
                Switch on
              </Button>
            ) : (
              <Button asChild size="sm" variant="paper">
                <Link to={to("payments/live")} preventScrollReset>
                  Switch on
                </Link>
              </Button>
            )
          ) : (
            <>
              <Button asChild size="sm" variant="paper">
                <Link to={to("payments/live")} preventScrollReset>
                  Change percentage
                </Link>
              </Button>
              <Button asChild size="sm" variant="paper">
                <Link to={to("payments/live-off")} preventScrollReset>
                  Switch off
                </Link>
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
