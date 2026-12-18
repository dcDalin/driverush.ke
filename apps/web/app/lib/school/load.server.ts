/**
 * Everything a school's dashboard shows, read once by its frame
 * (`layouts/school-layout.tsx`) and shared with the pages under it: the
 * school, the caller's place in it, branches, team, invites, students with
 * their progress, the pass set-up, its deals with DriveRush and earnings,
 * and (owner and staff) the
 * profile and logos. Earnings (the latest 50 payments and the database's
 * totals), the class at a glance and the school's cars in its livery
 * (`fleet`) are promises the pages show with `<Await>`: the frame draws
 * without waiting for them. Its live classes (`live`, owner 2026-12-18)
 * are read beside the dashboard: null if that read failed, so the rest
 * still draws. `signed-out`, `not-member` and `staff` are drawn by the
 * frame.
 *
 * DriveRush staff are not let in (owner, 2026-11-28): they create a school,
 * give it its livery and hand it over; the dashboard belongs to the school.
 * Their read-only look inside is in the console (`school-inside.tsx`).
 */
import { listSchoolDeals } from "~/database/billing/deals";
import {
  type Earnings,
  getSchoolBankRules,
  getSchoolEarnings,
  getSchoolPassInfo,
} from "~/database/billing/school";
import { getSchoolLiveStatus } from "~/database/live/deal";
import { getSchoolDashboard } from "~/database/schools/dashboard";
import { getSchoolFleet } from "~/database/schools/fleet";
import {
  type ClassOverview,
  getClassOverview,
} from "~/database/schools/progress";
import { getSchoolProfile } from "~/database/schools/queries";
import type { RequestContext } from "~/lib/auth/require.server";
import { type FleetLivery, toFleetLivery } from "~/lib/board/fleet";
import { mediaUrl } from "~/lib/board/school-catalog";
import { getServerEnv } from "~/lib/env/env.server";
import { nairobiStart, previousMonth, today } from "~/lib/ledger/dates";
import type { BankRules } from "~/lib/school/bank";
import type { LiveStatus } from "~/lib/school/live";
import { type Settled, settled, stream, unwrap, valueOr } from "~/lib/stream";
import { IdSchema } from "~/schemas/fields";

export async function loadSchool(
  { supabase, caller }: RequestContext,
  schoolId: string,
  /** The console helping a school set up: staff get the school, managing it. */
  { asStaff = false }: { asStaff?: boolean } = {},
) {
  if (!caller.signedIn) return { state: "signed-out" as const };
  // A typed address (`/school/test-school`) is no school of theirs, like any
  // other: the database would refuse it as "invalid input syntax for type
  // uuid", a break instead of an answer.
  if (!IdSchema.safeParse(schoolId).success) {
    return { state: "not-member" as const };
  }
  // All in one round trip: the school's pass set-up and profile are read
  // alongside the dashboard instead of after it, and earnings start with
  // them but are not waited for (streamed). Their errors are held until the
  // caller is known to belong (a stranger gets "not a member", not an
  // error), and the profile is dropped for anyone who does
  // not manage the school.
  // From the start of last month: the two months' totals are whole however
  // many paid (and the latest 50 come too, for the list).
  const earningsRead = stream(
    getSchoolEarnings(
      supabase,
      schoolId,
      nairobiStart(`${previousMonth(today().slice(0, 7))}-01`),
    ),
  );
  const classRead = stream(getClassOverview(supabase, schoolId));
  // The school's cars in its livery: the live one for the school, every
  // livery for staff (row level security decides).
  const mediaBase = getServerEnv().SUPABASE_URL;
  const fleet: Promise<Settled<FleetLivery[]>> = stream(
    getSchoolFleet(supabase, schoolId).then((rows) =>
      rows.map((row) => toFleetLivery(row, mediaBase)),
    ),
  );
  const [dashboard, profileRead, passInfoRead, dealsRead, liveRead, bankRead] =
    await Promise.all([
      getSchoolDashboard(supabase, {
        schoolId,
        userId: caller.userId,
        role: caller.role,
      }),
      stream(getSchoolProfile(supabase, schoolId)),
      stream(getSchoolPassInfo(supabase, schoolId)),
      // The school's deals with DriveRush (owner, 2026-12-03): a few rows.
      stream(listSchoolDeals(supabase, schoolId)),
      // Its live classes: on or why not, this week's hours (the money to the
      // owner and staff only, the database's rule). The console reads them
      // in its own frame (`routes/console/school.tsx`).
      asStaff ? settled(null) : stream(getSchoolLiveStatus(supabase, schoolId)),
      // How often its bank may change (owner, 2026-12-19): when the owner
      // may send a different one. The console reads it in its own frame.
      asStaff ? settled(null) : stream(getSchoolBankRules(supabase, schoolId)),
    ]);
  if (!dashboard) return { state: "not-member" as const };
  const { role, ...school } = dashboard;
  if (role === "staff" && !asStaff) {
    return { state: "staff" as const, schoolId };
  }
  // Admins staff added while the school is set up wait for the hand-over:
  // the school is not theirs to run yet (they are emailed then).
  if (role !== "staff" && school.school.status === "setup") {
    return { state: "setting-up" as const, name: school.school.name };
  }
  // The owner manages; so do staff, in the console only (structure, not
  // students: `schoolAction` and the database hold that line).
  const canManage = role === "owner" || role === "staff";
  const profile = canManage ? unwrap(profileRead) : null;
  const passInfo = unwrap(passInfoRead);
  const deals = unwrap(dealsRead);
  const live = valueOr(liveRead, null) as LiveStatus | null;
  const bankRules = valueOr(bankRead, null) as BankRules | null;
  const earnings: Promise<Earnings> = earningsRead.then(unwrap);
  const classOverview: Promise<ClassOverview> = classRead.then(unwrap);
  // Logos are shown from Storage by their public URL.
  const base = getServerEnv().SUPABASE_URL;
  const logoUrl = (ref: unknown) => {
    const path = (ref as { path?: unknown } | null)?.path;
    return typeof path === "string" ? mediaUrl(base, path) : null;
  };
  return {
    state: "ok" as const,
    ...school,
    role,
    canManage,
    profile,
    passInfo,
    deals,
    live,
    bankRules,
    earnings,
    classOverview,
    fleet,
    logos: {
      logo: logoUrl(profile?.logo),
      logo_mono: logoUrl(profile?.logo_mono),
    },
  };
}

export type SchoolData = Extract<
  Awaited<ReturnType<typeof loadSchool>>,
  { state: "ok" }
>;
