/**
 * `/console/schools/:schoolId/livery`: the school's liveries. Uploading one
 * and publishing, retiring or deleting one are modal routes over this list.
 * Under it, the school's cars in one of them (owner, 2026-12-16): the live
 * one, or any draft or retired one picked (`?livery=`), each car to open in
 * 3D, as the school sees its own on "Your cars".
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { UploadIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Label } from "@workspace/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/ui/select";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { Link, Outlet, useSearchParams } from "react-router";

import { LiveryList } from "~/components/console/school-liveries";
import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FleetGallery } from "~/components/livery/fleet-gallery";
import { requireStaff } from "~/lib/auth/require.server";
import { type FleetLivery, shownLivery } from "~/lib/board/fleet";
import { consoleAction } from "~/lib/console/action.server";
import {
  useConsoleSchool,
  useConsoleSchoolPath,
} from "~/lib/console/use-console-school";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/school-livery";

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

const STATUS_BADGE = {
  live: "green",
  draft: "amber",
  retired: "outline",
} as const;

function SchoolCars({
  liveries,
  name,
}: {
  liveries: FleetLivery[];
  name: string;
}) {
  const [params, setParams] = useSearchParams();
  const livery = shownLivery(liveries, params.get("livery"));
  if (!livery) return null;
  return (
    <Section
      title="Their cars"
      description="Every board vehicle in one of the school's liveries, as its owner and admins see their live one on Your cars. Open a car to turn it round."
      actions={
        liveries.length > 1 ? (
          <div className="flex items-center gap-2">
            <Label htmlFor="fleet-livery" className="sr-only">
              Livery
            </Label>
            <Select
              value={livery.id}
              onValueChange={(id) =>
                setParams(
                  (prev) => {
                    const next = new URLSearchParams(prev);
                    next.set("livery", id);
                    next.delete("car");
                    return next;
                  },
                  { replace: true, preventScrollReset: true },
                )
              }
            >
              <SelectTrigger id="fleet-livery" className="w-64 max-w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {liveries.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.label} ({l.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <Badge variant={STATUS_BADGE[livery.status]}>{livery.status}</Badge>
        )
      }
    >
      <FleetGallery key={livery.id} livery={livery} name={name} />
    </Section>
  );
}

export default function SchoolLivery() {
  const consoleSchoolPath = useConsoleSchoolPath();
  const { school } = useConsoleSchool();
  const inside = useSchool();
  const id = school.school.id;
  return (
    <>
      <Section
        title="Livery"
        description="The colours the school's cars wear on the board. A new one is a draft until you publish it."
        actions={
          <Button asChild variant="rush" size="sm">
            <Link
              to={consoleSchoolPath(id, "livery/upload")}
              preventScrollReset
            >
              <Icon icon={UploadIcon} size={16} />
              Upload livery
            </Link>
          </Button>
        }
      >
        <LiveryList liveries={school.liveries} schoolId={id} />
      </Section>
      {school.liveries.length > 0 ? (
        <Streamed
          resolve={inside.fleet}
          fallback={<Skeleton className="h-64 rounded-3xl" />}
        >
          {(liveries) => (
            <SchoolCars liveries={liveries} name={school.school.name} />
          )}
        </Streamed>
      ) : null}
      <Outlet />
    </>
  );
}
