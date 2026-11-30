/**
 * `/school/:schoolId/students/:linkId`: one student's practice on this
 * school's track (owner, 2026-11-30): readiness and what they need next,
 * twelve weeks of practice, the board course level by level ("done before
 * joining" for what they brought with them), the tasks giving trouble,
 * mistakes by road rule, mock tests, signs, and the NTSA test. Read from
 * `school_student_detail`; a student outside the person's branches is not
 * found. Move and release open the Students page's modals.
 */
import { data, Link, useLocation } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ArrowLeftIcon } from "~/components/brand/icons";
import { PageHeader } from "~/components/console/shell";
import { LearnerProgress } from "~/components/progress/learner-progress";
import { FrameError } from "~/components/school/frame-error";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { getStudentDetail } from "~/database/schools/progress";
import { getRequestClient } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/student";

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Nairobi",
});

export function meta({ loaderData }: Route.MetaArgs) {
  const s = loaderData?.student;
  return [
    {
      title: `${s?.full_name ?? s?.email ?? "Student"} | School dashboard | DriveRush`,
    },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  if (!caller.signedIn) throw data(null, { status: 401, headers });
  const detail = await getStudentDetail(
    supabase,
    params.schoolId,
    params.linkId,
  ).catch((error: { code?: string }) => {
    if (error.code === "42501") return null;
    throw error;
  });
  if (!detail) throw data(null, { status: 404, headers });
  return data(detail, { headers });
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <FrameError error={error} />;
}

export default function SchoolStudent({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  const { search } = useLocation();
  const { student, summary } = loaderData;
  const back = `${schoolPath(d.school.id, "students")}${search}`;
  const change = (verb: "move" | "release") =>
    `${schoolPath(d.school.id, `students/${student.link_id}/${verb}`)}${search}`;
  const otherBranch = d.branches.some(
    (b) =>
      b.is_active && b.id !== student.branch_id && d.myBranchIds.includes(b.id),
  );
  return (
    <>
      <Button asChild variant="quiet" size="sm" className="self-start">
        <Link to={back} prefetch="intent">
          <Icon icon={ArrowLeftIcon} size={16} />
          All students
        </Link>
      </Button>
      <PageHeader
        title={student.full_name ?? student.email}
        description={[
          student.full_name ? student.email : null,
          student.branch_name,
          student.joined_at
            ? `joined ${DATE.format(new Date(student.joined_at))}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          student.pass_running ? (
            <div className="flex flex-wrap gap-2">
              {otherBranch ? (
                <Button asChild variant="paper" size="sm">
                  <Link to={change("move")} preventScrollReset>
                    Move branch
                  </Link>
                </Button>
              ) : null}
              <Button asChild variant="paper" size="sm">
                <Link to={change("release")} preventScrollReset>
                  Release
                </Link>
              </Button>
            </div>
          ) : null
        }
      >
        {student.pass_running ? (
          student.pass_ends_at ? (
            <Badge variant="green">
              Paid until {DATE.format(new Date(student.pass_ends_at))}
            </Badge>
          ) : null
        ) : (
          <Badge variant="outline">
            Pass ended
            {student.pass_ends_at
              ? ` ${DATE.format(new Date(student.pass_ends_at))}`
              : ""}{" "}
            (view only)
          </Badge>
        )}
      </PageHeader>
      <LearnerProgress summary={summary} detail={loaderData} />
    </>
  );
}
