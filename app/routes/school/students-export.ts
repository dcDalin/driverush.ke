/**
 * `/school/:schoolId/students.csv`: the roster as a CSV file, with the same
 * search, show, branch and sort as the page it was downloaded from, every
 * page of it. Only the students the person may see (`school_roster`).
 */
import { data } from "react-router";

import { listSchoolRoster, type RosterRow } from "~/database/schools/progress";
import { getSchool, listBranches } from "~/database/schools/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { kenyaDay } from "~/lib/daily-drive";
import { rosterCsv } from "~/lib/school/roster-csv";
import { rosterParams } from "~/schemas/school";

import type { Route } from "./+types/students-export";

/**
 * Rows per read: the most the API answers at once (`max_rows`), and the
 * most `school_roster` gives. Each read works out the whole roster, so the
 * fewer reads the better.
 */
const CHUNK = 1000;
/** No school has more; a stop for a runaway loop. */
const MAX_ROWS = 20_000;

export async function loader({ request, params, url }: Route.LoaderArgs) {
  const { supabase, caller, headers } = await getRequestClient(request);
  if (!caller.signedIn) throw data(null, { status: 401, headers });
  const p = rosterParams(url.searchParams);
  const [school, branches] = await Promise.all([
    getSchool(supabase, params.schoolId),
    listBranches(supabase, params.schoolId),
  ]);
  if (!school) throw data(null, { status: 404, headers });

  const rows: RosterRow[] = [];
  try {
    for (let page = 1; rows.length < MAX_ROWS; page += 1) {
      const chunk = await listSchoolRoster(supabase, params.schoolId, {
        branchId: p.branch,
        search: p.q,
        filter: p.show,
        sort: p.sort,
        when: p.when,
        page,
        pageSize: CHUNK,
      });
      rows.push(...chunk.students);
      if (page >= chunk.pages) break;
    }
  } catch (error) {
    if ((error as { code?: string }).code === "42501")
      throw data(null, { status: 403, headers });
    throw error;
  }

  const names = new Map(branches.map((b) => [b.id, b.name]));
  const file = `${school.slug}-students-${kenyaDay(Date.now())}.csv`;
  headers.set("Content-Type", "text/csv; charset=utf-8");
  headers.set("Content-Disposition", `attachment; filename="${file}"`);
  headers.set("Cache-Control", "private, no-store");
  return new Response(rosterCsv(rows, names), { headers });
}
