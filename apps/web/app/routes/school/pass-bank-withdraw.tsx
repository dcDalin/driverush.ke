/**
 * `/school/:schoolId/passes/bank/withdraw`: the owner takes back the bank
 * still waiting for DriveRush's check (owner, 2026-12-11), asked first in a
 * modal over the passes page. Its subaccount is switched off on Paystack; a
 * bank already being paid keeps being paid.
 */
import { CloseTo, ConfirmModal } from "~/components/console/route-modal";
import { requireUser } from "~/lib/auth/require.server";
import { schoolAction } from "~/lib/school/action.server";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/pass-bank-withdraw";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function PassBankWithdraw() {
  const d = useSchool();
  const closeTo = schoolPath(d.school.id, "passes");
  const waiting = d.passInfo?.pending_bank_label;
  if (!d.canManage || !waiting) return <CloseTo to={closeTo} />;
  const live = d.passInfo?.ready ? d.passInfo.bank_label : null;
  return (
    <ConfirmModal
      here={schoolPath(d.school.id, "passes/bank/withdraw")}
      closeTo={closeTo}
      label="Passes"
      title={`Withdraw ${waiting}?`}
      body={
        live
          ? `DriveRush will not check it, and ${live} keeps being paid. You can send another bank at any time.`
          : "DriveRush will not check it. Your learners can pay once you send a bank and DriveRush approves it."
      }
      confirm="Withdraw"
      fields={{ intent: "withdraw-bank" }}
    />
  );
}
