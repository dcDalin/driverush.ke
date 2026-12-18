/**
 * `/school/:schoolId/students/:linkId`: one student's practice on this
 * school's track (owner, 2026-11-30): readiness and what they need next,
 * twelve weeks of practice, the board course level by level ("done before
 * joining" for what they brought with them), the tasks giving trouble,
 * mistakes by road rule, mock tests, signs, and the NTSA test. Read from
 * `school_student_detail`; a student outside the person's branches is not
 * found. Move and release open the Students page's modals.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowLeftIcon } from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { data, Link, useLocation } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { LearnerProgress } from "~/components/progress/learner-progress";
import { FrameError } from "~/components/school/frame-error";
import { getStudentHistory } from "~/database/schools/activity";
import { getStudentDetail } from "~/database/schools/progress";
import { getRequestClient } from "~/lib/auth/require.server";
import { kenyaDates } from "~/lib/kenya-dates";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { actorWords, eventWords, joinedWords } from "~/lib/school/activity";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/student";

const DATE = kenyaDates({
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
  const refused = (error: { code?: string }) => {
    if (error.code === "42501" || error.code === "P0002") return null;
    throw error;
  };
  // The student and their history (who added, moved, released them) at once.
  const [detail, history] = await Promise.all([
    getStudentDetail(supabase, params.schoolId, params.linkId).catch(refused),
    getStudentHistory(supabase, params.schoolId, params.linkId).catch(refused),
  ]);
  if (!detail) throw data(null, { status: 404, headers });
  return data({ ...detail, history: history ?? [] }, { headers });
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
  const { student, summary, history } = loaderData;
  const branchName = (id: string) => d.branches.find((b) => b.id === id)?.name;
  const back = `${schoolPath(d.school.id, "students")}${search}`;
  const change = (verb: "move" | "release" | "enrol") =>
    `${schoolPath(d.school.id, `students/${student.link_id}/${verb}`)}${search}`;
  const otherBranch = d.branches.some(
    (b) => b.is_active && b.id !== student.branch_id,
  );
  // A learner who joined by themselves picked their branch, or left it and
  // was given the first (owner, 2026-12-05); it only matters with several.
  const choice = d.branches.length > 1 ? student.branch_choice : null;
  return (
    <>
      <Button
        asChild
        variant="quiet"
        size="sm"
        className="-mb-7 self-start sm:-mb-9"
      >
        <Link to={back} prefetch="intent">
          <Icon icon={ArrowLeftIcon} size={16} />
          All students
        </Link>
      </Button>
      <PageHeader
        title={student.full_name ?? student.email}
        description={[
          student.full_name ? student.email : null,
          choice === "picked"
            ? `${student.branch_name} (their pick)`
            : choice === "assigned"
              ? `${student.branch_name} (not their pick)`
              : student.branch_name,
          student.joined_at
            ? `joined ${DATE.format(new Date(student.joined_at))}`
            : null,
          joinedWords(
            student.source,
            student.added_by_name,
            student.school_enrolled_by_name,
          ),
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
      {choice === "assigned" ? (
        <Alert variant="warn">
          <AlertTitle>They did not pick a branch</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>
              They left the branch empty when they paid, so they start at{" "}
              {student.branch_name}, your first branch. Move them if they train
              elsewhere.
            </span>
            {student.pass_running && otherBranch ? (
              <Button asChild variant="paper" size="sm">
                <Link to={change("move")} preventScrollReset>
                  Move branch
                </Link>
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {student.source === "school_code" && !student.school_enrolled_at ? (
        <Alert variant="info">
          <AlertTitle>They joined by themselves</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>
              They found you on DriveRush and paid without your invite, so
              DriveRush charged them a self-enrolment fee on top of your price.
              Your share was not touched. Enrol them as your student and their
              next pass is your price, with no fee.
            </span>
            <Button asChild variant="paper" size="sm">
              <Link to={change("enrol")} preventScrollReset>
                Enrol as your student
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <LearnerProgress summary={summary} detail={loaderData} />
      <section
        aria-labelledby="student-history"
        className="flex flex-col gap-3"
      >
        <h2
          id="student-history"
          className="m-0 font-display text-[19px] font-semibold tracking-tight"
        >
          History
        </h2>
        {history.length === 0 ? (
          <p className="m-0 text-[14px] text-ink-3">Nothing recorded yet.</p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {history.map((e) => (
              <li
                key={e.event_id}
                className="flex flex-col gap-0.5 border-l-2 border-line pl-3"
              >
                <span className="text-[14px]">
                  <span className="font-semibold">{actorWords(e)}</span>{" "}
                  {eventWords(
                    { ...e, student_email: student.full_name ?? student.email },
                    branchName,
                  )}
                </span>
                <time
                  dateTime={e.occurred_at}
                  className="text-[12.5px] text-ink-3"
                >
                  {DATE.format(new Date(e.occurred_at))}
                </time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
