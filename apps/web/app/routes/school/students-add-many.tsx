/**
 * `/school/:schoolId/students/add-many`: "Add many", a modal over the
 * students list for a whole class at once. Paste emails (one per line, or
 * split by commas) or pick a CSV from the phone; up to 200 go to one
 * branch. Each is invited as "Add student" would, and the answer lists each
 * email: invited, or why not (already with you, not an email, today's
 * limit). The modal stays open on that list until "Done".
 */
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import {
  SelectField,
  ServerFormProvider,
  TextareaField,
} from "@workspace/ui/components/ui/forms/server";
import { Input } from "@workspace/ui/components/ui/input";
import { Label } from "@workspace/ui/components/ui/label";
import { HoneypotInputs } from "remix-utils/honeypot/react";

import {
  RouteModal,
  RouteModalBody,
  RouteModalFooter,
  RouteModalHeader,
  useCloseTo,
} from "~/components/console/route-modal";
import { requireUser } from "~/lib/auth/require.server";
import { useServerForm } from "~/lib/forms/use-server-form";
import { schoolAction } from "~/lib/school/action.server";
import { branchChoices } from "~/lib/school/branches";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";
import { ADD_MANY_MAX, AddStudentsSchema, emailsFrom } from "~/schemas/school";

import type { Route } from "./+types/students-add-many";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

type Row = { email: string; outcome: string; reason: string | null };

export default function StudentsAddMany() {
  const d = useSchool();
  const here = schoolPath(d.school.id, "students/add-many");
  const closeTo = useCloseTo(schoolPath(d.school.id, "students"));
  // Every open branch (an admin runs the whole school), theirs first.
  const branches = branchChoices(d.branches, d.defaultBranchId);
  const { methods, fetcher, formRef, busy } = useServerForm({
    schema: AddStudentsSchema,
    key: "add-students",
    action: here,
    defaultValues: {
      intent: "add-students",
      emails: "",
      branchId: d.defaultBranchId ?? "",
    },
  });
  const answer = fetcher.data as { ok?: boolean; rows?: Row[] } | undefined;
  const rows = fetcher.state === "idle" && answer?.ok ? answer.rows : null;
  const typed = methods.watch("emails") ?? "";
  const count = emailsFrom(typed).length;

  // A CSV or text file from the phone: its emails go into the box.
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    methods.setValue("emails", emailsFrom(text).join("\n"), {
      shouldValidate: true,
    });
  };

  return (
    <RouteModal closeTo={closeTo} label="Students" size="md" busy={busy}>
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
            title={rows ? "Your class" : "Add many students"}
            description={
              rows
                ? "Each invited student is emailed a link and joins from their account."
                : `Up to ${ADD_MANY_MAX} emails to one branch. Each student is emailed a link to join.`
            }
          />
          <RouteModalBody className="flex flex-col gap-3 pt-4">
            {rows ? (
              <ul className="flex flex-col divide-y divide-line">
                {rows.map((row) => (
                  <li
                    key={row.email}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span className="text-[14px] break-all">{row.email}</span>
                    {row.reason ? (
                      <span className="text-[13px] text-ink-3">
                        {row.reason}
                      </span>
                    ) : (
                      <Badge variant="outline">Invited</Badge>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <HoneypotInputs />
                <SelectField
                  name="branchId"
                  label="Branch"
                  disabled={busy}
                  options={branches.map((b) => ({
                    label: b.name,
                    value: b.id,
                  }))}
                />
                <TextareaField
                  name="emails"
                  label="Emails"
                  description={
                    count
                      ? `${count} ${count === 1 ? "email" : "emails"} found.`
                      : "One per line, or split by commas. Names and other columns are left out."
                  }
                  disabled={busy}
                  textareaProps={{
                    rows: 8,
                    placeholder: "wanjiru@gmail.com\nkamau@gmail.com",
                    autoFocus: true,
                  }}
                />
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="add-many-file">Or pick a CSV file</Label>
                  <Input
                    id="add-many-file"
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    disabled={busy}
                    onChange={(e) => void readFile(e.target.files?.[0])}
                  />
                </div>
              </>
            )}
          </RouteModalBody>
          <RouteModalFooter
            closeTo={closeTo}
            busy={busy}
            cancelLabel={rows ? "Done" : "Cancel"}
          >
            {rows ? null : (
              <Button
                type="submit"
                variant="rush"
                isLoading={busy}
                disabled={branches.length === 0}
              >
                {count > 1 ? `Invite ${count} students` : "Invite"}
              </Button>
            )}
          </RouteModalFooter>
        </fetcher.Form>
      </ServerFormProvider>
    </RouteModal>
  );
}
