/**
 * `/console/free-passes/new`: "Send a free pass", a modal over the list (su
 * only; the database checks again; owner, 2026-12-18). One email, a name
 * to greet them, how many months (3 unless said) and who it is for.
 * DriveRush emails it; only that email can start it.
 */
import {
  InputField,
  TextareaField,
} from "@workspace/ui/components/ui/forms/server";

import { ModalForm } from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { SendFreePassSchema } from "~/schemas/billing";

import type { Route } from "./+types/free-passes-new";

const HERE = "/console/free-passes/new";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

export default function SendFreePass() {
  const form = useServerForm({
    schema: SendFreePassSchema,
    key: "send-free-pass",
    action: HERE,
    defaultValues: {
      intent: "send-free-pass" as const,
      email: "",
      fullName: "",
      months: 3,
      note: "",
    },
  });
  return (
    <ModalForm
      form={form}
      here={HERE}
      closeTo="/console/free-passes"
      label="Free passes"
      title="Send a free pass"
      description="DriveRush emails them a link. They sign in or sign up with this email and start their months, after any pass they have running. It never counts as a sale."
      submit="Send the free pass"
    >
      <InputField
        name="email"
        label="Their email"
        description="Only an account with this email can start it."
        disabled={form.busy}
        inputProps={{
          type: "email",
          inputMode: "email",
          autoComplete: "off",
          autoFocus: true,
          placeholder: "name@gmail.com",
        }}
      />
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <InputField
          name="fullName"
          label="Their name (optional)"
          description="To greet them in the email."
          disabled={form.busy}
          inputProps={{ autoComplete: "off", placeholder: "Wanjiku Mwangi" }}
        />
        <InputField
          name="months"
          label="Months"
          disabled={form.busy}
          inputProps={{ type: "number", inputMode: "numeric", min: 1, max: 12 }}
        />
      </div>
      <TextareaField
        name="note"
        label="Who it is for"
        description="Kept in DriveRush's audit trail and on the list."
        disabled={form.busy}
        textareaProps={{
          rows: 2,
          placeholder: "Agent trying it before bringing on schools in Kisumu.",
        }}
      />
    </ModalForm>
  );
}
