/**
 * `/school/:schoolId/reports.csv?month=YYYY-MM`: a month's report as a CSV
 * file for a spreadsheet (`reportCsv`), the same figures as the Reports
 * page. The money rows only for the owner (and staff): the database leaves
 * them out for an admin. Anyone else gets 404 (the school is not theirs to
 * see) or 403.
 */
import { data } from "react-router";

import { getSchool, listBranches } from "~/database/schools/queries";
import { getSchoolReport } from "~/database/schools/reports";
import { getRequestClient } from "~/lib/auth/require.server";
import { reportCsv, reportMonth } from "~/lib/school/report";

import type { Route } from "./+types/reports-export";

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  if (!caller.signedIn) throw data(null, { status: 401, headers });
  const month = reportMonth(url.searchParams.get("month"));
  const [school, branches] = await Promise.all([
    getSchool(supabase, params.schoolId),
    listBranches(supabase, params.schoolId),
  ]);
  if (!school) throw data(null, { status: 404, headers });

  let report;
  try {
    report = await getSchoolReport(supabase, params.schoolId, month);
  } catch (error) {
    if ((error as { code?: string }).code === "42501")
      throw data(null, { status: 403, headers });
    throw error;
  }

  const names = new Map(branches.map((b) => [b.id, b.name]));
  headers.set("Content-Type", "text/csv; charset=utf-8");
  headers.set(
    "Content-Disposition",
    `attachment; filename="${school.slug}-report-${month}.csv"`,
  );
  headers.set("Cache-Control", "private, no-store");
  return new Response(reportCsv(report, names), { headers });
}
