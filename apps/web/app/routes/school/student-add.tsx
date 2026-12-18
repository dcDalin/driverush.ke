/**
 * `/school/:schoolId/students/add`: "Add student", a modal over the
 * students list. An email and one of the person's open branches; the
 * student is emailed a link and joins from their account.
 */
import { Button } from "@workspace/ui/components/ui/button";
import {
  InputField,
  SelectField,
  ServerFormProvider,
} from "@workspace/ui/components/ui/forms/server";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import {
  RouteModal,
  RouteModalBody,
  RouteModalFooter,
  RouteModalHeader,
  useCloseTo,
  useCloseWhenDone,
} from "~/components/console/route-modal";
import { requireUser } from "~/lib/auth/require.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { schoolAction } from "~/lib/school/action.server";
import { branchChoices } from "~/lib/school/branches";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { AddStudentSchema } from "~/schemas/school";

import type { Route } from "./+types/student-add";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function StudentAdd() {
  const d = useSchool();
  const here = schoolPath(d.school.id, "students/add");
  const closeTo = useCloseTo(schoolPath(d.school.id, "students"));
  // Every open branch (an admin runs the whole school), theirs first.
  const branches = branchChoices(d.branches, d.defaultBranchId);
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: AddStudentSchema,
    key: "add-student",
    action: here,
    defaultValues: {
      intent: "add-student",
      email: "",
      branchId: d.defaultBranchId ?? "",
    },
  });
  // Accepted: the dialog goes at once, the list under it re-reads.
  const closing = useCloseWhenDone(fetcher, closeTo);

  return (
    <RouteModal
      closeTo={closeTo}
      label="Students"
      busy={busy}
      closing={closing}
    >
      <ServerFormProvider methods={methods}>
        <fetcher.Form
          ref={formRef}
          method="post"
          action={here}
          onSubmit={methods.handleSubmit}
          noValidate
          className="contents"
        >
          <RouteModalHeader
            title="Add student"
            description="They are emailed a link to join. They join when they pay your pass with this email."
          />
          <RouteModalBody className="flex flex-col gap-3 pt-4">
            <HoneypotInputs />
            <InputField
              name="email"
              label="Student's email"
              disabled={busy}
              inputProps={{
                type: "email",
                inputMode: "email",
                placeholder: "name@gmail.com",
                autoFocus: true,
              }}
            />
            <SelectField
              name="branchId"
              label="Branch"
              disabled={busy}
              options={branches.map((b) => ({ label: b.name, value: b.id }))}
            />
          </RouteModalBody>
          <RouteModalFooter closeTo={closeTo} busy={busy}>
            <Button
              type="submit"
              variant="rush"
              isLoading={busy}
              disabled={branches.length === 0}
            >
              Add student
            </Button>
          </RouteModalFooter>
        </fetcher.Form>
      </ServerFormProvider>
    </RouteModal>
  );
}
