/**
 * `/school/:schoolId/passes`: the code learners pay through and the link
 * to hand out; the owner sets the price and sends the bank (DriveRush checks
 * it). The school's deal with DriveRush, linking to its Agreement page
 * (owner, 2026-12-03), with its live classes' part when it has them (owner,
 * 2026-12-18). Then what the school earned (every branch, for the
 * owner and admins).
 */
import { Button } from "@workspace/ui/components/ui/button";
import { Link, Outlet } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { PassPanel, StreamedEarnings } from "~/components/school/pass-panel";
import { requireUser } from "~/lib/auth/require.server";
import { currentDeal, daySaid, keepsSaid } from "~/lib/payments/deal";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/passes";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function SchoolPasses() {
  const d = useSchool();
  const deal = currentDeal(d.deals);
  return (
    <>
      <PageHeader
        title="Passes"
        description="How your learners pay for the full course through you, and what you have earned."
      />
      <div className="flex flex-col gap-10">
        <PassPanel
          schoolId={d.school.id}
          schoolName={d.school.name}
          info={d.passInfo}
          canManage={d.canManage}
          bankRules={d.bankRules}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface p-5 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-6">
          <p className="m-0 text-[14px] text-ink-2">
            {deal ? (
              <>
                Your deal with DriveRush: it keeps{" "}
                <strong className="text-ink">
                  {keepsSaid(deal.driverush_percent, deal.live_percent)}
                </strong>
                , until {daySaid(deal.ends_on)}.
              </>
            ) : (
              "Your deal with DriveRush: what it keeps of each pass."
            )}
          </p>
          <Button asChild size="sm" variant="paper">
            <Link to={schoolPath(d.school.id, "agreement")}>
              Read the agreement
            </Link>
          </Button>
        </div>
        <StreamedEarnings
          rows={d.earnings}
          ready={d.passInfo?.ready ?? false}
          // A payment for each learner who paid (renewals add more).
          expected={d.students.filter((s) => s.status !== "pending").length}
        />
      </div>
      <Outlet />
    </>
  );
}
