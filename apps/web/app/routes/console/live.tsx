/**
 * `/console/live`: live classes across DriveRush (owner, 2026-12-18;
 * docs/live/economics.md), for staff. The totals, every school with a live
 * deal in force (on, waiting for its owner or paused), each linking to its
 * Payments tab where it is switched, the su's settings (read only for staff;
 * "Edit settings" is the su's, a modal route `live/settings`) and what they
 * give a full school at the usual prices, worked out by the app's mirror of
 * the formula (`weeklyHoursAt`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { EditIcon, LiveIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import { data, Link, Outlet } from "react-router";

import { PageHeader, Section, StatTile } from "~/components/console/shell";
import {
  getLiveSettings,
  listLiveSchools,
  type LiveSchool,
  type LiveSettings,
} from "~/database/live/deal";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { consoleSchoolPath } from "~/lib/console/use-console-school";
import { hoursSaid, weeklyHoursAt } from "~/lib/live/allowance";
import {
  LIVE_STANDING_BADGE,
  LIVE_STANDING_LABEL,
  liveStanding,
} from "~/lib/live/status-words";
import { cutOf, daySaid, kesSaid } from "~/lib/payments/deal";

import type { Route } from "./+types/live";

export function meta() {
  return [
    { title: "Live classes | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, context: router }: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok) return data(GATED, { headers });
  const [schools, settings] = await Promise.all([
    listLiveSchools(supabase),
    getLiveSettings(supabase),
  ]);
  return data({ su: gate.su, schools, settings }, { headers });
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

/** The prices the preview works out (KES a month). */
const PREVIEW_PRICES = [300, 500, 700, 1000, 1500, 3000] as const;

export default function ConsoleLive({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  const { su, schools, settings } = loaderData;
  const by = { on: 0, waiting: 0, paused: 0, off: 0 };
  for (const s of schools) by[liveStanding(s)] += 1;
  const running = schools.filter((s) => s.live_on);
  const students = running.reduce((n, s) => n + (s.active_students ?? 0), 0);
  const hours = running.reduce((n, s) => n + (s.class_hours_shown ?? 0), 0);
  const month = schools.reduce((n, s) => n + (s.live_kes_this_month ?? 0), 0);
  return (
    <>
      <PageHeader
        title="Live classes"
        description="Schools that opt in pay DriveRush a live percentage more of each pass, and their students get live classes for it. Each school is switched on its Payments tab."
        actions={
          su ? (
            <Button asChild variant="paper">
              <Link to="/console/live/settings" preventScrollReset>
                <Icon icon={EditIcon} size={16} />
                Edit settings
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          icon={LiveIcon}
          label="Running"
          value={by.on}
          note={`${by.waiting} waiting for their owner, ${by.paused} paused.`}
          tone={by.on > 0 ? "good" : "neutral"}
        />
        <StatTile
          label="Students in live schools"
          value={students}
          note="Active students of the schools where classes run."
        />
        <StatTile
          label="Class-hours this week"
          value={hoursSaid(hours)}
          note="Every running school's, added up."
        />
        <StatTile
          label="Live money this month"
          value={<Money>{kesSaid(month)}</Money>}
          note="The live part of passes paid this month (Nairobi)."
        />
      </div>

      <Section
        title="Schools"
        description="Every school with a live deal in force. Open one to switch it or change its percentage."
      >
        <SchoolsTable schools={schools} />
      </Section>

      <Section
        title="Settings"
        description={
          su
            ? "The su's. A change applies to new live deals (the default and the range) and to this week's hours at once; deals and payments keep their percentages."
            : "The su's: only a DriveRush su changes them."
        }
      >
        {settings ? (
          <SettingsTiles settings={settings} />
        ) : (
          <p className="m-0 text-[14px] text-ink-3">No settings yet.</p>
        )}
      </Section>

      {settings ? (
        <Section
          title="What a full school gets"
          description={`Class-hours a week at the default ${settings.live_percent_default}% when every pass is at that price. The number of students cancels out, up to the largest class (${settings.max_learners}). Rounded down to the half hour.`}
        >
          <PreviewTable settings={settings} />
        </Section>
      ) : null}
      <Outlet />
    </>
  );
}

function SchoolsTable({ schools }: { schools: LiveSchool[] }) {
  if (schools.length === 0) {
    return (
      <p className="m-0 rounded-2xl border border-line bg-surface px-5 py-4 text-[14.5px] text-ink-3">
        No school has live classes yet. Switch them on from a school's Payments
        tab.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>School</TableHead>
            <TableHead>Live classes</TableHead>
            <TableHead className="text-right">Deal + live</TableHead>
            <TableHead>Since</TableHead>
            <TableHead className="text-right">Students</TableHead>
            <TableHead className="text-right">This week</TableHead>
            <TableHead className="text-right">This month</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {schools.map((s) => {
            const standing = liveStanding(s);
            return (
              <TableRow key={s.school_id}>
                <TableCell className="font-semibold">
                  <Link
                    to={consoleSchoolPath(s.school_id, "payments")}
                    className="underline-offset-4 hover:underline"
                  >
                    {s.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={LIVE_STANDING_BADGE[standing]}>
                      {LIVE_STANDING_LABEL[standing]}
                    </Badge>
                    {s.first_month ? (
                      <Badge variant="outline">first month</Badge>
                    ) : null}
                    {!s.takes_payments ? (
                      <Badge variant="outline">no live bank</Badge>
                    ) : null}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.deal_percent}% + {s.live_percent ?? 0}% ={" "}
                  {s.deal_percent + (s.live_percent ?? 0)}%
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {s.live_since ? daySaid(s.live_since) : "Not yet"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.active_students ?? 0}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  {s.live_on ? hoursSaid(s.class_hours_shown ?? 0) : "None"}
                </TableCell>
                <TableCell className="text-right">
                  <Money>{kesSaid(s.live_kes_this_month ?? 0)}</Money>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function SettingsTiles({ settings: s }: { settings: LiveSettings }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <StatTile
        label="Live percentage"
        value={`${s.live_percent_default}%`}
        note={`A new live deal's, on top of the deal. Staff may set ${s.live_percent_min}% to ${s.live_percent_max}%.`}
      />
      <StatTile
        label="Ceiling"
        value={`${s.total_percent_max}%`}
        note="The most DriveRush keeps of a pass: the deal and live classes together."
      />
      <StatTile
        label="Spent on hours"
        value={`${Math.round(Number(s.spend_share) * 100)}%`}
        note="Of the live money, the share that pays for class-hours."
      />
      <StatTile
        label="A learner-hour costs"
        value={<Money>{`KES ${Number(s.learner_hour_kes).toFixed(2)}`}</Money>}
        note={`Largest class ${s.max_learners} learners.`}
      />
      <StatTile
        label="Fewest hours a week"
        value={hoursSaid(Number(s.min_weekly_class_hours))}
        note={`For a school with live money. First month: ${s.first_month_weeks} weeks.`}
      />
      <StatTile
        label="Recordings kept"
        value={`${s.recording_days} days`}
        note={`Changed ${daySaid(s.updated_at)}.`}
      />
    </div>
  );
}

function PreviewTable({ settings: s }: { settings: LiveSettings }) {
  const formula = {
    spendShare: Number(s.spend_share),
    learnerHourKes: Number(s.learner_hour_kes),
    maxLearners: s.max_learners,
    minWeeklyClassHours: Number(s.min_weekly_class_hours),
  };
  const percent = s.live_percent_default;
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Pass price</TableHead>
            <TableHead className="text-right">Live part of a pass</TableHead>
            <TableHead className="text-right">Class-hours a week</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {PREVIEW_PRICES.map((price) => (
            <TableRow key={price}>
              <TableCell>
                <Money>{kesSaid(price)}</Money>
              </TableCell>
              <TableCell className="text-right">
                <Money>{kesSaid(cutOf(price, percent))}</Money>
              </TableCell>
              <TableCell className="text-right font-semibold">
                {hoursSaid(weeklyHoursAt(price, percent, formula))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
