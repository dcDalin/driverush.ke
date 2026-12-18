/**
 * The value dashboards through their routes (owner, 2026-12-03): the
 * school overview's trends, the Branches comparison, the Reports page and
 * its CSV (the owner with money, an admin without, a stranger refused), and
 * the console's Growth page and school Reports tab (staff only).
 * Needs the local stack with the fixture (`npm run db:reset`) or the demo.
 */
import { describe, expect, it } from "vitest";

import { kenyaMonth, previousMonth } from "~/lib/school/report";
import { loader as growthLoader } from "~/routes/console/growth";
import { loader as consoleOverviewLoader } from "~/routes/console/overview";
import { loader as consoleReportsLoader } from "~/routes/console/school-reports";
import { loader as branchesLoader } from "~/routes/school/branches";
import { loader as overviewLoader } from "~/routes/school/overview";
import { loader as reportsLoader } from "~/routes/school/reports";
import { loader as reportsCsvLoader } from "~/routes/school/reports-export";

import { schoolIdBySlug } from "../db/helpers";
import {
  consoleArgs,
  getRequest,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

async function asOf(
  email: string,
  path: string,
  params: Record<string, string> = {},
) {
  return { request: getRequest(path, await signInCookies(email)), params };
}

/** The branch table the page streams (owner, 2026-12-05); null when refused. */
const compareOf = async (res: { data: { compare: Promise<unknown> } }) => {
  const read = (await res.data.compare) as
    | {
        ok: true;
        value: { name: string; students: number; earned_kes: unknown }[] | null;
      }
    | { ok: false; error: unknown };
  if (!read.ok) throw read.error;
  return read.value;
};

describe("a school's value pages", () => {
  it("streams the overview's new students, and money only for the owner", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const owner = await run(async () =>
      overviewLoader(
        routeArgs(
          await asOf("owner@heltz.test", `/school/${heltz}`, {
            schoolId: heltz,
          }),
        ),
      ),
    );
    expect(owner.status).toBe(200);
    expect(await owner.data.weeks).toHaveLength(12);
    const months = await owner.data.revenue;
    expect(months).toHaveLength(6);
    expect(months.at(-1).passes).toBeGreaterThanOrEqual(1);

    const admin = await run(async () =>
      overviewLoader(
        routeArgs(
          await asOf("cbd.admin@heltz.test", `/school/${heltz}`, {
            schoolId: heltz,
          }),
        ),
      ),
    );
    expect(await admin.data.weeks).toHaveLength(12);
    expect(await admin.data.revenue).toBeNull();
  });

  it("compares branches: money for the owner, learning for an admin", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const path = `/school/${heltz}/branches`;
    const owner = await run(async () =>
      branchesLoader(
        routeArgs(await asOf("owner@heltz.test", path, { schoolId: heltz })),
      ),
    );
    const ownerRows = await compareOf(owner);
    const cbd = ownerRows!.find(
      (b: { name: string }) => b.name === "Nairobi CBD",
    );
    expect(cbd?.students).toBeGreaterThanOrEqual(1);
    expect(cbd?.earned_kes).not.toBeNull();

    const admin = await run(async () =>
      branchesLoader(
        routeArgs(
          await asOf("westlands.admin@heltz.test", path, { schoolId: heltz }),
        ),
      ),
    );
    const adminRows = await compareOf(admin);
    expect(adminRows!.length).toBe(ownerRows!.length);
    expect(
      adminRows!.every((b: { earned_kes: unknown }) => b.earned_kes === null),
    ).toBe(true);

    const stranger = await run(async () =>
      branchesLoader(
        routeArgs(await asOf("owner@topgear.test", path, { schoolId: heltz })),
      ),
    );
    expect(await compareOf(stranger)).toBeNull();
  });

  /** The report the page streams (owner, 2026-12-05); null when refused. */
  const reportOf = async (res: { data: { report: Promise<unknown> } }) => {
    const read = (await res.data.report) as
      | { ok: true; value: { month: string; money: unknown } | null }
      | { ok: false; error: unknown };
    if (!read.ok) throw read.error;
    return read.value;
  };

  it("opens a month's report, this month unless asked", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const owner = await run(async () =>
      reportsLoader(
        routeArgs(
          await asOf("owner@heltz.test", `/school/${heltz}/reports`, {
            schoolId: heltz,
          }),
        ),
      ),
    );
    expect(owner.data.month).toBe(kenyaMonth());
    expect(owner.data.months).toHaveLength(12);
    expect((await reportOf(owner))?.money).not.toBeNull();

    const last = previousMonth(kenyaMonth());
    const admin = await run(async () =>
      reportsLoader(
        routeArgs(
          await asOf(
            "cbd.admin@heltz.test",
            `/school/${heltz}/reports?month=${last}`,
            { schoolId: heltz },
          ),
        ),
      ),
    );
    expect(admin.data.month).toBe(last);
    const adminReport = await reportOf(admin);
    expect(adminReport?.month).toBe(`${last}-01`);
    expect(adminReport?.money).toBeNull();

    const stranger = await run(async () =>
      reportsLoader(
        routeArgs(
          await asOf("owner@topgear.test", `/school/${heltz}/reports`, {
            schoolId: heltz,
          }),
        ),
      ),
    );
    // Not this school's: the report is refused, the page shows nothing.
    expect(await reportOf(stranger)).toBeNull();
  });

  it("downloads the report as a CSV: money for the owner, none for an admin, nothing for a stranger", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const path = `/school/${heltz}/reports.csv?month=${kenyaMonth()}`;
    const owner = (await reportsCsvLoader(
      routeArgs(await asOf("owner@heltz.test", path, { schoolId: heltz })),
    )) as Response;
    expect(owner.headers.get("Content-Type")).toContain("text/csv");
    expect(owner.headers.get("Content-Disposition")).toContain(
      `heltz-report-${kenyaMonth()}.csv`,
    );
    const ownerCsv = await owner.text();
    expect(ownerCsv).toContain("Students enrolled");
    expect(ownerCsv).toContain("You earned (KES)");

    const admin = (await reportsCsvLoader(
      routeArgs(await asOf("cbd.admin@heltz.test", path, { schoolId: heltz })),
    )) as Response;
    const adminCsv = await admin.text();
    expect(adminCsv).toContain("Students enrolled");
    expect(adminCsv).not.toContain("KES");

    const stranger = await run(async () =>
      reportsCsvLoader(
        routeArgs(await asOf("owner@topgear.test", path, { schoolId: heltz })),
      ),
    );
    // Another school's owner cannot even see the school: not found.
    expect(stranger.status).toBe(404);
    const nobody = await run(() =>
      reportsCsvLoader(
        routeArgs({ request: getRequest(path), params: { schoolId: heltz } }),
      ),
    );
    expect(nobody.status).toBe(401);
  });
});

describe("the console's growth", () => {
  it("streams the funnel and money by month for staff", async () => {
    const page = await run(async () =>
      growthLoader(
        routeArgs(
          await asOf("admin@driverush.test", "/console/growth?period=90"),
        ),
      ),
    );
    expect(page.data.period).toBe("90");
    const c = await page.data.conversion;
    expect(c.days).toBe(90);
    expect(c.funnel.signups).toBeGreaterThanOrEqual(c.funnel.paid);
    expect(await page.data.months).toHaveLength(6);

    // Under the console layout, whose middleware asks the gate first.
    const overview = await run(async () =>
      consoleOverviewLoader(
        await consoleArgs(await asOf("admin@driverush.test", "/console")),
      ),
    );
    expect((await overview.data.converting).days).toBe(30);
  });

  it("opens a school's report for staff, with the money", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const page = await run(async () =>
      consoleReportsLoader(
        routeArgs(
          await asOf("su@driverush.test", `/console/schools/${heltz}/reports`, {
            schoolId: heltz,
          }),
        ),
      ),
    );
    const read = (await page.data.report) as
      { ok: true; value: { money: unknown } } | { ok: false; error: unknown };
    if (!read.ok) throw read.error;
    expect(read.value.money).not.toBeNull();
  });

  it("is staff only", async () => {
    for (const email of ["owner@heltz.test", "amina@learner.test"]) {
      const page = await run(async () =>
        growthLoader(routeArgs(await asOf(email, "/console/growth"))),
      );
      expect(page.data, email).toEqual({ gated: true });
    }
  });
});
