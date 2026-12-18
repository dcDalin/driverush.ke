/**
 * `/console/insights`: how learning on DriveRush is going (owner,
 * 2026-11-30), for DriveRush, schools and investors, over 7, 30 or 90 days
 * (`?period=`) against the period before: who is active, growth and
 * conversion, the course funnel, outcomes, retention by sign-up week, and
 * school by school. Streamed: the page draws first. Definitions in
 * `docs/progress.md`.
 */
import { Money } from "@workspace/ui/components/ui/money";
import {
  Skeleton,
  SkeletonGhost,
  SkeletonGroup,
} from "@workspace/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import * as React from "react";
import { Await, data } from "react-router";

import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { FilterSelect } from "~/components/list/filter-select";
import {
  getLearningMetrics,
  type LearningMetrics,
} from "~/database/console/learners";
import { countConsoleSchools } from "~/database/console/queries";
import {
  getReferralStats,
  type ReferralStats,
} from "~/database/referrals/referrals";
import { getRequestClient } from "~/lib/auth/require.server";
import { UNITS } from "~/lib/board/curriculum";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import { kenyaDates } from "~/lib/kenya-dates";
import { InsightsPeriodSchema } from "~/schemas/console";

import type { Route } from "./+types/insights";

const DailyChart = React.lazy(() => import("~/components/charts/daily-chart"));

const KES = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  maximumFractionDigits: 0,
});
const WEEK = kenyaDates({
  day: "numeric",
  month: "short",
});

export function meta() {
  return [
    { title: "Insights | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({
  request,
  context: router,
  url,
}: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = consoleGateOf(router);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const { period } = InsightsPeriodSchema.parse(
    Object.fromEntries(url.searchParams),
  );
  // Not awaited: the page draws, the numbers stream in. Only how many
  // schools are live is waited for (one quick count) so the waiting page
  // holds their rows; the funnel's levels are the course's own, in code
  // (owner, 2026-12-05: nothing moves when the numbers land).
  const metrics = getLearningMetrics(supabase, Number(period));
  // Learner invites (owner, 2026-12-03): how friends bring friends.
  const referrals = getReferralStats(supabase, Number(period));
  for (const read of [metrics, referrals]) read.catch(() => undefined);
  const counts = await countConsoleSchools(supabase);
  return data(
    {
      period,
      metrics,
      referrals,
      liveSchools: counts.active,
      funnelLevels: UNITS.flatMap((u) => u.levels).filter(
        (l) => l.kind !== "mock",
      ).length,
    },
    { headers },
  );
}

const PERIODS = [
  { value: "all", label: "Last 30 days" },
  { value: "7", label: "Last 7 days" },
  { value: "90", label: "Last 90 days" },
] as const;

const pct = (n: number, of: number) =>
  of > 0 ? `${Math.round((n / of) * 100)}%` : "–";

function trend(now: number, before: number) {
  if (before === 0) return now > 0 ? "new this period" : "none before";
  const change = Math.round(((now - before) / before) * 100);
  return change === 0
    ? "same as the period before"
    : `${change > 0 ? "+" : ""}${change}% on the period before`;
}

/**
 * Typical figures for the page drawn as a ghost while the real ones stream
 * (`SkeletonGhost`): every level of the course's funnel, nine sign-up weeks
 * (eight and this one), each live school and a day for each of the period.
 */
function standInMetrics(
  days: number,
  levels: number,
  schools: number,
): LearningMetrics {
  return {
    days,
    activity: {
      today: 40,
      week: 200,
      month: 600,
      period: 600,
      previous: 500,
      minutes_per_active_week: 45,
    },
    growth: {
      signups: 300,
      previous: 250,
      learners: 3000,
      activated: 120,
      activation_base: 300,
      paid_30d: 30,
      paying_now: 200,
      paywall_seen: 150,
      paywall_paid_7d: 20,
    },
    funnel: Array.from({ length: levels }, (_, i) => ({
      level_id: String(i),
      n: i + 1,
      title: "A level of the course",
      kind: "drive",
      learners: Math.max(1, 300 - i * 5),
    })),
    outcomes: {
      mocks: 80,
      mock_passes: 50,
      ntsa_passed: 20,
      ntsa_failed: 5,
      ready_now: 60,
      median_days_to_ready: 12,
    },
    retention: Array.from({ length: 9 }, (_, i) => ({
      week: new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10),
      size: 40,
      w1: 20,
      w2: 15,
      w3: 12,
      w4: 10,
    })),
    schools: Array.from({ length: schools }, (_, i) => ({
      school_id: String(i),
      name: "Some Driving Academy",
      slug: "",
      enrolled: 40,
      active_week: 20,
      avg_readiness: 45,
      ready: 8,
      self_joined: 5,
      invited: 35,
      passes: 12,
      revenue_kes: 14400,
    })),
    daily: Array.from({ length: days }, (_, i) => ({
      day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
      active: 40,
      signups: 10,
      minutes: 600,
    })),
  };
}

function Body({ m }: { m: LearningMetrics }) {
  const top = Math.max(1, ...m.funnel.map((f) => f.learners));
  const ntsa = m.outcomes.ntsa_passed + m.outcomes.ntsa_failed;
  return (
    <div className="flex flex-col gap-10 sm:gap-12">
      <Section title="Activity">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatTile label="Active today" value={m.activity.today} />
          <StatTile label="Active this week" value={m.activity.week} />
          <StatTile label="Active this month" value={m.activity.month} />
          <StatTile
            label={`Active in ${m.days} days`}
            value={m.activity.period}
            note={trend(m.activity.period, m.activity.previous)}
          />
        </div>
        <div className="rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
          <React.Suspense
            fallback={
              <SkeletonGroup label="Drawing the chart">
                <Skeleton className="h-56 rounded-2xl" />
              </SkeletonGroup>
            }
          >
            <DailyChart points={m.daily} />
          </React.Suspense>
        </div>
        <p className="m-0 text-[13px] text-ink-3">
          {m.activity.minutes_per_active_week} minutes practised a week by each
          active learner.
        </p>
      </Section>

      <Section title="Growth and passes">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatTile
            label="Sign-ups"
            value={m.growth.signups}
            note={trend(m.growth.signups, m.growth.previous)}
          />
          <StatTile
            label="Activated"
            value={pct(m.growth.activated, m.growth.activation_base)}
            note="finished 5 levels in their first week"
          />
          <StatTile
            label="Paid within 30 days"
            value={pct(m.growth.paid_30d, m.growth.signups)}
            note="of this period's sign-ups"
          />
          <StatTile
            label="Paywall to pass"
            value={pct(m.growth.paywall_paid_7d, m.growth.paywall_seen)}
            note={`of ${m.growth.paywall_seen} who met a locked level, paid within 7 days`}
          />
          <StatTile
            label="Learners"
            value={m.growth.learners}
            note="with an account"
          />
          <StatTile
            label="Paying now"
            value={m.growth.paying_now}
            note="a pass runs"
          />
        </div>
      </Section>

      <Section title="Outcomes">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatTile
            label="Ready for the test"
            value={m.outcomes.ready_now}
            note="80% readiness or more"
          />
          <StatTile
            label="Mock tests passed"
            value={pct(m.outcomes.mock_passes, m.outcomes.mocks)}
            note={`of ${m.outcomes.mocks} taken`}
          />
          <StatTile
            label="Passed the NTSA test"
            value={pct(m.outcomes.ntsa_passed, ntsa)}
            note={`as learners told us (${ntsa} results)`}
          />
          <StatTile
            label="Days to ready"
            value={m.outcomes.median_days_to_ready ?? "–"}
            note="median, from first practice"
          />
        </div>
      </Section>

      <Section
        title="The course funnel"
        description="Learners who finished each level, in course order: where people stop."
      >
        <ol className="m-0 flex list-none flex-col gap-1 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
          {m.funnel.map((f) => (
            <li
              key={f.level_id}
              className="grid grid-cols-[2.5rem_1fr_3rem] items-center gap-2 text-[13px]"
            >
              <span className="text-ink-3 tabular-nums">{f.n}</span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate">{f.title}</span>
                <span
                  className="h-1.5 rounded-full bg-rush"
                  style={{ width: `${Math.max(1, (f.learners / top) * 100)}%` }}
                  aria-hidden
                />
              </span>
              <span className="text-right tabular-nums">{f.learners}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        title="Retention"
        description="Of each sign-up week, the share who practised again in the weeks after."
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Signed up</TableHead>
              <TableHead className="text-right">Learners</TableHead>
              <TableHead className="text-right">Week 1</TableHead>
              <TableHead className="text-right">Week 2</TableHead>
              <TableHead className="text-right">Week 3</TableHead>
              <TableHead className="text-right">Week 4</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {m.retention.map((r) => (
              <TableRow key={r.week}>
                <TableCell>{WEEK.format(new Date(r.week))}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.size}
                </TableCell>
                {[r.w1, r.w2, r.w3, r.w4].map((n, i) => (
                  <TableCell key={i} className="text-right tabular-nums">
                    {pct(n, r.size)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>

      <Section
        title="School by school"
        description={`Live schools: enrolled learners (and how many came on their own), practice this week, readiness, and passes sold in ${m.days} days.`}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>School</TableHead>
              <TableHead className="text-right">Enrolled</TableHead>
              <TableHead className="text-right">On their own</TableHead>
              <TableHead className="text-right">Active</TableHead>
              <TableHead className="text-right">Readiness</TableHead>
              <TableHead className="text-right">Ready</TableHead>
              <TableHead className="text-right">Passes</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {m.schools.map((s) => (
              <TableRow key={s.school_id}>
                <TableCell className="font-semibold">{s.name}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.enrolled}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {pct(s.self_joined, s.enrolled)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {pct(s.active_week, s.enrolled)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.avg_readiness}%
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.ready}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.passes}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <Money>{KES.format(s.revenue_kes)}</Money>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </div>
  );
}

/** Learner invites over the period (`admin_referral_stats`). */
function Referrals({ r, days }: { r: ReferralStats; days: number }) {
  return (
    <Section
      title="Friends invited"
      description={`Learners' invite links over the last ${days} days: accounts made through one, and friends who then bought a pass (each earns their inviter free days).`}
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="Joined through a friend"
          value={r.joined}
          note={`invited by ${r.inviters} ${r.inviters === 1 ? "learner" : "learners"}`}
        />
        <StatTile
          label="Then bought a pass"
          value={pct(r.paid, r.joined)}
          note={`${r.paid} friends`}
        />
        <StatTile label="Free days given" value={r.daysGranted} />
        <StatTile
          label="Taken back"
          value={r.reversed}
          note="a friend's pass refunded"
        />
      </div>
    </Section>
  );
}

export default function ConsoleInsights({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  return (
    <>
      <PageHeader
        title="Insights"
        description="How learning on DriveRush is going: activity, growth, the course, outcomes, retention and schools."
        actions={
          <FilterSelect param="period" label="Period" options={PERIODS} />
        }
      />
      <React.Suspense
        fallback={
          <SkeletonGhost label="Reading the numbers">
            <Body
              m={standInMetrics(
                Number(loaderData.period),
                loaderData.funnelLevels,
                loaderData.liveSchools,
              )}
            />
          </SkeletonGhost>
        }
      >
        <Await
          resolve={loaderData.metrics}
          errorElement={
            <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-8 text-[14px] text-ink-3">
              The numbers did not load. Reload to try again.
            </p>
          }
        >
          {(m) => <Body m={m} />}
        </Await>
      </React.Suspense>
      <React.Suspense
        fallback={
          <SkeletonGhost label="Reading invites" className="mt-10 sm:mt-12">
            <Referrals
              r={{
                joined: 4,
                paid: 1,
                daysGranted: 30,
                reversed: 0,
                inviters: 3,
              }}
              days={Number(loaderData.period)}
            />
          </SkeletonGhost>
        }
      >
        <Await resolve={loaderData.referrals} errorElement={null}>
          {(r) => (
            <div className="mt-10 sm:mt-12">
              <Referrals r={r} days={Number(loaderData.period)} />
            </div>
          )}
        </Await>
      </React.Suspense>
    </>
  );
}
