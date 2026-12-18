/**
 * `/school/:schoolId/live/:verb`: the owner switches live classes on or
 * off (owner, 2026-12-18; docs/live/economics.md), asked first in a modal
 * over the Live classes page, with what it does to each pass at their
 * price. Either way it is a new deal from today, accepted at once and
 * emailed with the agreement; the database brings Paystack's split in step.
 *
 *   on   while off and nothing blocks it (`owner_blocked`)
 *   off  while on, paused, or waiting for the owner's yes after DriveRush
 *        switched them on (declining it: the deal the owner accepted
 *        before covers the one without live, so students keep coming);
 *        not in the 7 days after they started (owner, 2026-12-19), which
 *        never holds a switch-on still waiting for the owner's yes
 */
import { Money } from "@workspace/ui/components/ui/money";
import { useParams } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { CloseTo, ConfirmModal } from "~/components/console/route-modal";
import { requireUser } from "~/lib/auth/require.server";
import { percentSaid } from "~/lib/payments/deal";
import { schoolAction } from "~/lib/school/action.server";
import {
  liveLockedUntil,
  liveMoney,
  liveStateOf,
  lockAheadSaid,
} from "~/lib/school/live";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/live-switch";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function LiveSwitch() {
  const d = useSchool();
  const { verb = "" } = useParams();
  const closeTo = schoolPath(d.school.id, "live");
  const here = schoolPath(d.school.id, `live/${verb}`);
  const s = d.live;
  const paused =
    d.school.status === "suspended" || d.school.status === "archived";
  if (!s || d.role !== "owner" || paused) return <CloseTo to={closeTo} />;
  const state = liveStateOf(s);
  const money = liveMoney(s);

  if (verb === "on" && state === "off" && !s.owner_blocked) {
    return (
      <ConfirmModal
        here={here}
        closeTo={closeTo}
        label="Live classes"
        title="Switch on live classes?"
        body={
          <>
            {money ? (
              <>
                DriveRush keeps {percentSaid(money.livePercent)} more of each
                pass, {percentSaid(money.dealPercent + money.livePercent)} in
                all, to pay for them. At your price,{" "}
                <Money>{kes(money.priceKes)}</Money>, you earn{" "}
                <Money>{kes(money.schoolKesWith)}</Money> a pass instead of{" "}
                <Money>{kes(money.schoolKesWithout)}</Money>, less Paystack's
                fee.{" "}
              </>
            ) : (
              "DriveRush keeps a little more of each pass to pay for them. "
            )}
            Passes already bought keep what was agreed. It is a new agreement
            from today, and we email it to you. {lockAheadSaid()}
          </>
        }
        confirm="Switch on"
        fields={{ intent: "set-live", on: "on" }}
      />
    );
  }

  if (
    verb === "off" &&
    (state === "on" || state === "paused" || state === "waiting") &&
    !liveLockedUntil(s)
  ) {
    return (
      <ConfirmModal
        here={here}
        closeTo={closeTo}
        label="Live classes"
        title="Switch off live classes?"
        body={
          <>
            {money ? (
              <>
                DriveRush goes back to keeping {percentSaid(money.dealPercent)}{" "}
                of each pass, so you earn{" "}
                <Money>{kes(money.schoolKesWithout)}</Money> a pass at your
                price, less Paystack's fee.{" "}
              </>
            ) : null}
            Class time already paid for stays until the passes that paid for it
            end; no new passes add to it. It is a new agreement from today: we
            email it to you, and you can switch them on again later.
          </>
        }
        confirm="Switch off"
        fields={{ intent: "set-live", on: "off" }}
      />
    );
  }

  // Not a change that applies now (done a moment ago, or blocked).
  return <CloseTo to={closeTo} />;
}
