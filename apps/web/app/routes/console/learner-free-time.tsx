/**
 * `/console/learners/:userId/free-time`: "Give free time", a modal over one
 * learner (su only; the database checks again; owner, 2026-12-06). Months
 * and days on their own progress, after any pass they have running, with a
 * note saying why (DriveRush's audit trail keeps it). Never a sale.
 */
import {
  InputField,
  TextareaField,
} from "@workspace/ui/components/ui/forms/server";
import { useParams } from "react-router";

import { ModalForm } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { GrantTimeSchema } from "~/schemas/billing";

import type { Route } from "./+types/learner-free-time";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function LearnerFreeTime() {
  const { userId = "" } = useParams();
  const here = `/console/learners/${userId}/free-time`;
  const form = useServerForm({
    schema: GrantTimeSchema,
    key: `grant-time:${userId}`,
    action: here,
    defaultValues: {
      intent: "grant-time" as const,
      userId,
      months: 1,
      days: 0,
      note: "",
    },
  });
  return (
    <ModalForm
      form={form}
      here={here}
      closeTo={`/console/learners/${userId}`}
      label="Learner"
      title="Give free time"
      description="The whole course on their own progress, after any pass they have running. It never counts as a sale."
      submit="Give the time"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <InputField
          name="months"
          label="Months"
          disabled={form.busy}
          inputProps={{
            type: "number",
            inputMode: "numeric",
            min: 0,
            max: 12,
            autoFocus: true,
          }}
        />
        <InputField
          name="days"
          label="Days"
          disabled={form.busy}
          inputProps={{ type: "number", inputMode: "numeric", min: 0, max: 90 }}
        />
      </div>
      <TextareaField
        name="note"
        label="Why"
        description="Kept in DriveRush's audit trail."
        disabled={form.busy}
        textareaProps={{ rows: 2, placeholder: "Won the TikTok giveaway." }}
      />
    </ModalForm>
  );
}
