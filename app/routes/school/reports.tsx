/**
 * `/school/:schoolId/reports` (owner, 2026-12-03): a month of the school
 * in plain words, to read, print or download (`?month=YYYY-MM`, this month
 * by default; the last twelve on the picker). Owners and admins; the money
 * block is the owner's (the database leaves it out for an admin).
 * `ReportView` draws it; `reports.csv` is the same month as a file.
 */
import { data } from "react-router";

import { PageHeader } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FrameError } from "~/components/school/frame-error";
import {
  ReportActions,
  ReportSkeleton,
  ReportView,
} from "~/components/school/report-view";
import { getSchoolReport, type SchoolReport } from "~/database/schools/reports";
import { getRequestClient } from "~/lib/auth/require.server";
import { cachedClientLoader } from "~/lib/offline/client-cache";
import { schoolPath } from "~/lib/school/nav";
import { reportMonth, reportMonths } from "~/lib/school/report";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/reports";

export function meta() {
  return [
    { title: "Reports | School dashboard | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  if (!caller.signedIn) return data(null, { headers });
  const month = reportMonth(url.searchParams.get("month"));
  // The month and its choices come with the frame; the report streams in
  // behind its place (owner, 2026-12-05). Refused (not this school's): the
  // page shows nothing, as before.
  const report = stream(
    getSchoolReport(supabase, params.schoolId, month).catch(
      (error: unknown) => {
        if ((error as { code?: string }).code === "42501") return null;
        throw error;
      },
    ),
  );
  return data({ month, months: reportMonths(), report }, { headers });
}

/** Offline, the last answer stays on screen (`cachedClientLoader`). */
export const clientLoader = (args: Route.ClientLoaderArgs) =>
  cachedClientLoader(args);

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <FrameError error={error} />;
}

export default function SchoolReports({ loaderData }: Route.ComponentProps) {
  const d = useSchool();
  const known = useSeen<SchoolReport>("school-report");
  if (!loaderData) return null;
  const { month, months, report } = loaderData;
  const branchNames = new Map(d.branches.map((b) => [b.id, b.name]));
  const studentTo = (linkId: string) =>
    schoolPath(d.school.id, `students/${linkId}`);
  return (
    <>
      <PageHeader
        title="Reports"
        description={
          d.canManage
            ? "A month of your school: students, practice, who is ready, who needs help, branch by branch and your money. Print it or keep it as a spreadsheet."
            : "A month of your school: students, practice, who is ready, who needs help and branch by branch. Print it or keep it as a spreadsheet."
        }
      >
        {/* Under the title, not beside it: three controls wrap on a phone. */}
        <ReportActions
          months={months}
          csvHref={`${schoolPath(d.school.id, "reports.csv")}?month=${month}`}
        />
      </PageHeader>
      <Streamed
        resolve={report}
        fallback={
          known ? (
            <ReportView
              report={known}
              branchNames={branchNames}
              studentTo={studentTo}
            />
          ) : (
            <ReportSkeleton
              schoolName={d.school.name}
              month={month}
              thisMonth={month === months[0]?.value}
              money={d.canManage}
            />
          )
        }
      >
        {(read) =>
          read ? (
            <>
              <Seen name="school-report" value={read} />
              <ReportView
                report={read}
                branchNames={branchNames}
                studentTo={studentTo}
              />
            </>
          ) : null
        }
      </Streamed>
    </>
  );
}
