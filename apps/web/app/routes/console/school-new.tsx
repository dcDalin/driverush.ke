/**
 * `/console/schools/new`: "New school", a modal over the school list. The
 * school's name, its short name and, if staff have it, the owner's email.
 * Without an email the school starts in set-up, hidden from everyone until
 * staff hand it over; with one it is live at once. Either way the console
 * opens the new school's page.
 *
 * Its first deal comes with it (owner, 2026-12-03): the percentage of each
 * pass DriveRush keeps (10% to 50%, 40% unless agreed otherwise; owner
 * 2026-12-06, 40% since 2026-12-10) and for how many
 * months (6). The owner is emailed the agreement with their invite, or at
 * the hand-over.
 */
import { Button } from "@workspace/ui/components/ui/button";
import {
  InputField,
  ServerFormProvider,
} from "@workspace/ui/components/ui/forms/server";
import * as React from "react";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import {
  RouteModal,
  RouteModalBody,
  RouteModalFooter,
  RouteModalHeader,
  useCloseTo,
} from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import {
  DEAL_PERCENT_DEFAULT,
  DEAL_PERCENT_MAX,
  DEAL_PERCENT_MIN,
} from "~/schemas/billing";
import { CreateSchoolSchema } from "~/schemas/console";

import type { Route } from "./+types/school-new";

const HERE = "/console/schools/new";

export function meta() {
  return [
    { title: "New school | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

/*
 * No loader: the page under this modal (the schools list, the staff list)
 * only draws it for staff (a su for staff), so opening it costs no server
 * trip. The action checks again.
 */

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

/** "Top Gear Driving School" → "top-gear-driving-school". */
function slugOf(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export default function SchoolNew() {
  const closeTo = useCloseTo("/console/schools");
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: CreateSchoolSchema,
    key: "create-school",
    action: HERE,
    defaultValues: {
      intent: "create-school",
      name: "",
      slug: "",
      ownerEmail: "",
      percent: DEAL_PERCENT_DEFAULT,
      months: 6,
    },
  });
  // The short name follows the name until staff type their own.
  const slugTouched = methods.formState.dirtyFields.slug;
  const name = methods.watch("name");
  React.useEffect(() => {
    if (!slugTouched) methods.setValue("slug", slugOf(name ?? ""));
  }, [name, slugTouched, methods]);

  return (
    <RouteModal closeTo={closeTo} label="Schools">
      <ServerFormProvider methods={methods}>
        <fetcher.Form
          ref={formRef}
          method="post"
          action={HERE}
          onSubmit={methods.handleSubmit}
          noValidate
          className="contents"
        >
          <RouteModalHeader
            title="New school"
            description="With the owner's email, they get the school at once and fill in the rest. Leave it empty to upload the livery first: the school stays hidden until you hand it over."
          />
          <RouteModalBody className="flex flex-col gap-3 pt-4">
            <HoneypotInputs />
            <InputField
              name="name"
              label="School name"
              disabled={busy}
              inputProps={{
                placeholder: "Heltz Driving Academy",
                autoFocus: true,
              }}
            />
            <InputField
              name="slug"
              label="Short name (for links)"
              description="Lowercase, like heltz. It is the school's address on DriveRush."
              disabled={busy}
              inputProps={{ placeholder: "heltz" }}
            />
            <InputField
              name="ownerEmail"
              label="Owner's email (optional)"
              disabled={busy}
              inputProps={{
                type: "email",
                inputMode: "email",
                placeholder: "owner@school.co.ke",
              }}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <InputField
                name="percent"
                label="DriveRush keeps (% of each pass)"
                description={`The deal: ${DEAL_PERCENT_MIN}% to ${DEAL_PERCENT_MAX}% of the school's price. Usually ${DEAL_PERCENT_DEFAULT}%.`}
                disabled={busy}
                inputProps={{
                  type: "number",
                  inputMode: "numeric",
                  min: DEAL_PERCENT_MIN,
                  max: DEAL_PERCENT_MAX,
                  step: 1,
                }}
              />
              <InputField
                name="months"
                label="For (months)"
                description="Then it carries on until a new deal."
                disabled={busy}
                inputProps={{
                  type: "number",
                  inputMode: "numeric",
                  min: 1,
                  max: 24,
                }}
              />
            </div>
          </RouteModalBody>
          <RouteModalFooter closeTo={closeTo} busy={busy}>
            <Button type="submit" variant="rush" isLoading={busy}>
              Create school
            </Button>
          </RouteModalFooter>
        </fetcher.Form>
      </ServerFormProvider>
    </RouteModal>
  );
}
