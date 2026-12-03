/**
 * `/console/schools/:schoolId/reports` (owner, 2026-12-03): the school's
 * monthly report, as its owner sees it (money included), for DriveRush
 * staff: the same `ReportView`, month picker, print and CSV (the CSV is
 * the school's own `reports.csv`, which serves staff too).
 */
import { data } from "react-router";

import { ReportActions, ReportView } from "~/components/school/report-view";
import { getSchoolReport } from "~/database/schools/reports";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import { schoolPath } from "~/lib/school/nav";
import { reportMonth, reportMonths } from "~/lib/school/report";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/school-reports";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const month = reportMonth(url.searchParams.get("month"));
  const report = await getSchoolReport(supabase, params.schoolId, month);
  return data({ month, months: reportMonths(), report }, { headers });
}

export default function ConsoleSchoolReports({
  loaderData,
}: Route.ComponentProps) {
  const d = useSchool();
  if ("gated" in loaderData) return null;
  const { month, months, report } = loaderData;
  return (
    <>
      <ReportActions
        months={months}
        csvHref={`${schoolPath(d.school.id, "reports.csv")}?month=${month}`}
      />
      <ReportView
        report={report}
        branchNames={new Map(d.branches.map((b) => [b.id, b.name]))}
      />
    </>
  );
}
