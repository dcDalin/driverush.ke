/**
 * `/console/free-passes/:inviteId/withdraw`: withdraw a free pass still
 * waiting (su only; the database checks again). Its link stops working;
 * nothing is emailed.
 */
import { useParams } from "react-router";

import { ConfirmModal } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";

import type { Route } from "./+types/free-passes-withdraw";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function WithdrawFreePass() {
  const { inviteId = "" } = useParams();
  return (
    <ConfirmModal
      here={`/console/free-passes/${inviteId}/withdraw`}
      closeTo="/console/free-passes"
      label="Free passes"
      title="Withdraw this free pass?"
      body="Its link stops working and they cannot start it. Nothing is emailed. To give it again, send a new one."
      confirm="Withdraw it"
      fields={{ intent: "withdraw-free-pass", inviteId }}
    />
  );
}
