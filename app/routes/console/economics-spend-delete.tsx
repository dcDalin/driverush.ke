/**
 * `/console/economics/spend/:entryId/delete`: remove one spend entry (su
 * only; the database checks again). It is kept but no longer counted, and
 * the removal is in DriveRush's audit trail.
 */
import { useParams } from "react-router";

import { ConfirmModal, useCloseTo } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";

import type { Route } from "./+types/economics-spend-delete";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SpendDelete() {
  const { entryId = "" } = useParams();
  const closeTo = useCloseTo("/console/economics");
  return (
    <ConfirmModal
      here={`/console/economics/spend/${entryId}/delete`}
      closeTo={closeTo}
      label="Unit economics"
      title="Remove this spend?"
      body="It stops counting in CAC, margin and every window. The audit trail keeps a record of it."
      confirm="Remove it"
      fields={{ intent: "delete-cost-entry", id: entryId }}
    />
  );
}
