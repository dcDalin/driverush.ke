/**
 * `/console/schools/:schoolId/reports` (owner, 2026-12-03): the school's
 * monthly report, as its owner sees it (money included), for DriveRush
 * staff: the same `ReportView`, month picker, print and CSV (the CSV is
 * the school's own `reports.csv`, which serves staff too).
 */
import { data } from "react-router";

import { Streamed } from "~/components/data/streamed";
import {
  ReportActions,
  ReportSkeleton,
  ReportView,
} from "~/components/school/report-view";
import { getSchoolReport, type SchoolReport } from "~/database/schools/reports";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { schoolPath } from "~/lib/school/nav";
import { reportMonth, reportMonths } from "~/lib/school/report";
import { useSchool } from "~/lib/school/use-school";
import { stream } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

import type { Route } from "./+types/school-reports";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const month = reportMonth(url.searchParams.get("month"));
  // The month and its choices hold the page; the report streams in behind
  // its place (owner, 2026-12-05).
  const report = stream(getSchoolReport(supabase, params.schoolId, month));
  return data({ month, months: reportMonths(), report }, { headers });
}

export default function ConsoleSchoolReports({
  loaderData,
}: Route.ComponentProps) {
  const d = useSchool();
  const known = useSeen<SchoolReport>("console-school-report");
  if ("gated" in loaderData) return null;
  const { month, months, report } = loaderData;
  const branchNames = new Map(d.branches.map((b) => [b.id, b.name]));
  return (
    <>
      <ReportActions
        months={months}
        csvHref={`${schoolPath(d.school.id, "reports.csv")}?month=${month}`}
      />
      <Streamed
        resolve={report}
        fallback={
          known ? (
            <ReportView report={known} branchNames={branchNames} />
          ) : (
            <ReportSkeleton
              schoolName={d.school.name}
              month={month}
              thisMonth={month === months[0]?.value}
              money
            />
          )
        }
      >
        {(read) => (
          <>
            <Seen name="console-school-report" value={read} />
            <ReportView report={read} branchNames={branchNames} />
          </>
        )}
      </Streamed>
    </>
  );
}
