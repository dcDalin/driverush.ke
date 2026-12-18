/**
 * `/school/:schoolId/students/:linkId/:verb`: one change to one student, in
 * a modal over the students list (its filters kept):
 *
 *   move      to another open branch the person works in (searched by
 *             name or town; says when a self-joined learner did not pick
 *             theirs, owner 2026-12-05)
 *   release   end their enrolment with the school now (they keep their pass)
 *   withdraw  take back an invite they have not taken up
 *   enrol     take a learner who joined by themselves on as the school's
 *             own (owner, 2026-12-05): no self-enrolment fee from their
 *             next pass
 */
import { Button } from "@workspace/ui/components/ui/button";
import { Label } from "@workspace/ui/components/ui/label";
import { SearchableDropdown } from "@workspace/ui/components/ui/searchable-dropdown";
import * as React from "react";
import { useFetcher, useParams } from "react-router";

import {
  CloseTo,
  ConfirmModal,
  RouteModal,
  RouteModalBody,
  RouteModalFooter,
  RouteModalHeader,
  useCloseTo,
  useCloseWhenDone,
} from "~/components/console/route-modal";
import { requireUser } from "~/lib/auth/require.server";
import { schoolAction } from "~/lib/school/action.server";
import { branchChoices } from "~/lib/school/branches";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/student-change";

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

export default function StudentChange() {
  const d = useSchool();
  const { linkId = "", verb = "" } = useParams();
  const closeTo = useCloseTo(schoolPath(d.school.id, "students"));
  const here = schoolPath(d.school.id, `students/${linkId}/${verb}`);
  const student = d.students.find((s) => s.id === linkId);
  const elsewhere = branchChoices(
    d.branches,
    d.defaultBranchId,
    student?.branchId,
  );
  // Gone (released or withdrawn a moment ago), or not a change we know.
  if (!student) return <CloseTo to={closeTo} />;
  const who = student.name ?? student.email;

  if (verb === "move" && elsewhere.length > 0 && student.status !== "pending") {
    return (
      <MoveModal
        here={here}
        closeTo={closeTo}
        who={who}
        linkId={linkId}
        branches={elsewhere}
        notPicked={
          student.branchChoice === "assigned"
            ? (d.branches.find((b) => b.id === student.branchId)?.name ??
              "your first branch")
            : null
        }
      />
    );
  }
  if (verb === "release" && student.status !== "pending") {
    return (
      <ConfirmModal
        here={here}
        closeTo={closeTo}
        label="Students"
        title={`Release ${who}?`}
        body="You stop seeing their progress now. The pass they paid you for stays theirs until it ends; to see them again, add them again."
        confirm="Release"
        fields={{ intent: "release-student", linkId }}
      />
    );
  }
  if (
    verb === "enrol" &&
    student.status !== "pending" &&
    student.selfJoined &&
    !student.enrolledBySchool
  ) {
    return (
      <ConfirmModal
        here={here}
        closeTo={closeTo}
        label="Students"
        title={`Enrol ${who} as your student?`}
        body={`${who} found you on DriveRush and joined by themselves, so DriveRush charged them a self-enrolment fee on top of your price. Your share was never touched. Enrol them and their next pass is your price, with no fee. We tell them.`}
        confirm="Enrol as my student"
        fields={{ intent: "enrol-student", linkId }}
      />
    );
  }
  if (verb === "withdraw" && student.status === "pending") {
    return (
      <ConfirmModal
        here={here}
        closeTo={closeTo}
        label="Students"
        title={`Withdraw the invite to ${student.email}?`}
        body="The link in their email stops working. You can add them again later."
        confirm="Withdraw"
        fields={{ intent: "cancel-student", linkId }}
      />
    );
  }
  return <CloseTo to={closeTo} />;
}

function MoveModal({
  here,
  closeTo,
  who,
  linkId,
  branches,
  notPicked,
}: {
  here: string;
  closeTo: string;
  who: string;
  linkId: string;
  branches: { id: string; name: string; town: string | null }[];
  /** They joined by themselves and left the branch: where they were put. */
  notPicked: string | null;
}) {
  const fetcher = useFetcher({ key: `move-student:${linkId}` });
  const busy = fetcher.state !== "idle";
  useCloseWhenDone(fetcher, closeTo);
  const [target, setTarget] = React.useState(branches[0]?.id ?? "");
  return (
    <RouteModal closeTo={closeTo} label="Students">
      <RouteModalHeader
        title={`Move ${who}`}
        description={
          notPicked
            ? `They did not pick a branch when they paid, so they started at ${notPicked}. Their pass and progress carry over. Only the branch changes.`
            : "Their pass and progress carry over. Only the branch changes."
        }
      />
      <RouteModalBody className="flex flex-col gap-2 pt-4">
        <Label htmlFor="move-to">To branch</Label>
        <SearchableDropdown
          id="move-to"
          plain
          items={branches.map((b) => ({
            value: b.id,
            label: b.name,
            description: b.town ?? undefined,
          }))}
          value={target}
          onSelect={(item) => item && setTarget(item.value)}
          selectPlaceholder="Pick a branch"
          searchPlaceholder="Branch or town"
          notFoundPlaceholder="No branch by that name or town."
          disabled={busy}
        />
      </RouteModalBody>
      <RouteModalFooter closeTo={closeTo} busy={busy}>
        <Button
          type="button"
          variant="rush"
          isLoading={busy}
          disabled={!target}
          onClick={() =>
            void fetcher.submit(
              { intent: "move-student", linkId, branchId: target },
              { method: "POST", action: here },
            )
          }
        >
          Move
        </Button>
      </RouteModalFooter>
    </RouteModal>
  );
}
