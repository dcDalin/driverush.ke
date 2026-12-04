/**
 * `/console/schools/:schoolId/livery/:liveryId/stills`: the livery's board
 * pictures, photographed in this browser, a modal over the livery list.
 * `?auto=1` (straight after an upload) saves them as soon as they are taken.
 */
import * as React from "react";
import { useParams, useSearchParams } from "react-router";

import { LiveryStills } from "~/components/console/livery-stills";
import {
  CloseTo,
  RouteModal,
  RouteModalBody,
  RouteModalHeader,
} from "~/components/console/route-modal";
import { requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";

import type { Route } from "./+types/school-livery-stills";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData(), request);
}

export default function SchoolLiveryStills() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school } = useConsoleSchool();
  const { liveryId = "" } = useParams();
  const [params] = useSearchParams();
  const [busy, setBusy] = React.useState(false);
  const id = school.school.id;
  const closeTo = consoleSchoolPath(id, "livery");
  const livery = school.liveries.find((l) => l.id === liveryId);
  if (!livery) return <CloseTo to={closeTo} />;
  return (
    <RouteModal closeTo={closeTo} label={livery.label} size="md" busy={busy}>
      <RouteModalHeader
        title="Board pictures"
        description="The 3D board in this livery, the picture the site shows for the board and when a link is shared. It is drawn in this browser: keep the tab in front until it is taken."
      />
      <RouteModalBody className="pt-4 pb-6">
        <LiveryStills
          schoolId={id}
          liveryId={liveryId}
          action={consoleSchoolPath(id, `livery/${liveryId}/stills`)}
          auto={params.get("auto") === "1"}
          onBusy={setBusy}
        />
      </RouteModalBody>
    </RouteModal>
  );
}
