/**
 * `/console/growth` (owner, 2026-12-03: "we need to see how everything is
 * doing, how well we are converting users to paid"): over 7, 30 or 90 days
 * (`?period=`, 30 by default), in order:
 *
 *   Converting        the funnel: new learners, started, saw an offer,
 *                     started paying, paid; each with its share of the step
 *                     before, and the median days to pay
 *   Where offers work offers shown by surface, and passes bought within 7 days
 *   How buyers came   a school (invite, class, code), a friend, or direct
 *   Checkouts         started on Paystack, and how they ended
 *   Money by month    6 months: passes, what learners paid, DriveRush's and
 *                     schools' earnings, the average school cut
 *   Schools           ranked by what they sold in the period
 *   Promotions        a link to PostHog (`promo_shown` is PostHog only)
 *
 * Streamed: the page draws first (`admin_conversion`, `admin_revenue_months`).
 */
import * as React from "react";
import { Await, data, Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { TrafficLoader } from "~/components/brand/traffic-loader";
import { type BarSeries, GroupedBars } from "~/components/charts/grouped-bars";
import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { FilterSelect } from "~/components/list/filter-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  type Conversion,
  getConversion,
  getRevenueMonthsAll,
  type RevenueMonthAll,
} from "~/database/console/growth";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import {
  CHANNEL_LABELS,
  funnelSteps,
  sayPercent,
  SURFACE_LABELS,
} from "~/lib/console/growth";
import { sinceDay } from "~/lib/progress/format";
import { InsightsPeriodSchema } from "~/schemas/console";

import type { Route } from "./+types/growth";

const POSTHOG_EVENTS = "https://us.posthog.com/project/755646/activity/explore";

const MONTH = new Intl.DateTimeFormat("en-KE", {
  month: "short",
  timeZone: "UTC",
});
const MONTH_LONG = new Intl.DateTimeFormat("en-KE", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function meta() {
  return [
    { title: "Growth | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const context = await getRequestClient(request);
  const gate = await consoleGate(context);
  const { supabase, headers } = context;
  if (!gate.ok) return data(GATED, { headers });
  const { period } = InsightsPeriodSchema.parse(
    Object.fromEntries(url.searchParams),
  );
  // Not awaited: the page draws, the numbers stream in.
  return data(
    {
      period,
      conversion: getConversion(supabase, Number(period)),
      months: getRevenueMonthsAll(supabase, 6),
    },
    { headers },
  );
}

const PERIODS = [
  { value: "all", label: "Last 30 days" },
  { value: "7", label: "Last 7 days" },
  { value: "90", label: "Last 90 days" },
] as const;

const MONEY: BarSeries[] = [
  {
    key: "driverush",
    label: "DriveRush earned",
    say: "DriveRush earned",
    bar: "bg-rush",
    soft: "bg-rush/40",
  },
  {
    key: "schools",
    label: "Schools earned",
    say: "schools earned",
    bar: "bg-kenya-green",
    soft: "bg-kenya-green/45",
  },
];

function Waiting({ label }: { label: string }) {
  return (
    <div className="flex justify-center rounded-3xl border border-line bg-surface py-10 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      <TrafficLoader size="sm" aria-label={label} />
    </div>
  );
}

const failed = (
  <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
    Did not load. Reload to try again.
  </p>
);

function FunnelBody({ c }: { c: Conversion }) {
  const steps = funnelSteps(c.funnel);
  const top = Math.max(1, c.funnel.signups);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatTile
          label="New learners who paid"
          value={sayPercent(c.funnel.paid, c.funnel.signups)}
          note={`${c.funnel.paid} of ${c.funnel.signups} who signed up in ${c.days} days`}
        />
        <StatTile
          label="Days to pay"
          value={c.funnel.median_days_to_pay ?? "–"}
          note="the middle buyer, from sign-up to first pass"
        />
        <StatTile
          label="Checkouts paid"
          value={sayPercent(c.checkouts.paid, c.checkouts.started)}
          note={`${c.checkouts.started} started on Paystack, ${c.checkouts.waiting} still waiting, ${c.checkouts.failed} failed`}
        />
      </div>
      <ol
        aria-label="The funnel"
        className="m-0 flex list-none flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5"
      >
        {steps.map((s) => (
          <li key={s.key} className="flex flex-col gap-1">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-[14px] font-semibold text-ink">
                {s.label}{" "}
                <span className="font-normal text-ink-3">{s.meaning}</span>
              </span>
              <span className="text-[14px] text-ink tabular-nums">
                {s.count}
                {s.ofPrevious === null ? null : (
                  <span className="text-ink-3">
                    {" "}
                    · {s.ofPrevious}% of the step before
                  </span>
                )}
              </span>
            </span>
            <span
              className="h-2 rounded-full bg-rush"
              style={{ width: `${Math.max(1, (s.count / top) * 100)}%` }}
              aria-hidden
            />
          </li>
        ))}
      </ol>
      <p className="m-0 text-[13px] text-ink-3">
        Each step counts who got at least that far: a school's learner may pay
        without seeing an offer.
      </p>
    </div>
  );
}

function Surfaces({ c }: { c: Conversion }) {
  return (
    <Table aria-label="Where offers work">
      <TableHeader>
        <TableRow>
          <TableHead>Where</TableHead>
          <TableHead className="text-right">Shown to</TableHead>
          <TableHead className="text-right">Bought in 7 days</TableHead>
          <TableHead className="text-right">Share</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {c.surfaces.map((s) => (
          <TableRow key={s.surface}>
            <TableCell className="min-w-44">
              <span className="block font-semibold">
                {SURFACE_LABELS[s.surface].label}
              </span>
              <span className="block text-[13px] text-ink-3">
                {SURFACE_LABELS[s.surface].meaning}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">{s.shown}</TableCell>
            <TableCell className="text-right tabular-nums">
              {s.bought_7d}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {sayPercent(s.bought_7d, s.shown)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Channels({ c }: { c: Conversion }) {
  const passes = c.channels.reduce((n, x) => n + x.passes, 0);
  return (
    <Table aria-label="How buyers came">
      <TableHeader>
        <TableRow>
          <TableHead>How they came</TableHead>
          <TableHead className="text-right">Buyers</TableHead>
          <TableHead className="text-right">Passes</TableHead>
          <TableHead className="text-right">Share</TableHead>
          <TableHead className="text-right">Paid</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {c.channels.map((x) => (
          <TableRow key={x.channel}>
            <TableCell className="min-w-44">
              <span className="block font-semibold">
                {CHANNEL_LABELS[x.channel].label}
              </span>
              <span className="block text-[13px] text-ink-3">
                {CHANNEL_LABELS[x.channel].meaning}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {x.buyers}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {x.passes}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {sayPercent(x.passes, passes)}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              {kes(x.revenue_kes)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function MoneyBody({ months }: { months: RevenueMonthAll[] }) {
  const now = months.at(-1);
  return (
    <div className="flex flex-col gap-4">
      {now ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatTile
            label="Passes this month"
            value={now.own_passes + now.school_passes}
            note={`${now.own_passes} DriveRush's own, ${now.school_passes} through schools`}
          />
          <StatTile
            label="Learners paid"
            value={kes(now.revenue_kes)}
            note="this month, every pass"
          />
          <StatTile
            label="DriveRush earned"
            value={kes(Math.round(now.driverush_kes))}
            tone="good"
            note="own passes less Paystack's fee, plus each school's cut"
          />
          <StatTile
            label="Average school cut"
            value={now.avg_school_cut === null ? "–" : kes(now.avg_school_cut)}
            note="DriveRush's share of a school pass this month"
          />
        </div>
      ) : null}
      <GroupedBars
        title="DriveRush's and schools' earnings a month"
        groups={months.map((m) => {
          const day = new Date(`${m.month}T00:00:00Z`);
          return {
            key: m.month,
            short: MONTH.format(day),
            long: MONTH_LONG.format(day),
            values: {
              driverush: Math.round(m.driverush_kes),
              schools: Math.round(m.schools_kes),
            },
          };
        })}
        series={MONEY}
        format={(n) => kes(n)}
      />
      <Table aria-label="Money by month">
        <TableHeader>
          <TableRow>
            <TableHead>Month</TableHead>
            <TableHead className="text-right">Own passes</TableHead>
            <TableHead className="text-right">School passes</TableHead>
            <TableHead className="text-right">Learners paid</TableHead>
            <TableHead className="text-right">DriveRush earned</TableHead>
            <TableHead className="text-right">Schools earned</TableHead>
            <TableHead className="text-right">Average cut</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...months].reverse().map((m) => (
            <TableRow key={m.month}>
              <TableCell className="font-semibold whitespace-nowrap">
                {MONTH_LONG.format(new Date(`${m.month}T00:00:00Z`))}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {m.own_passes}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {m.school_passes}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                {kes(m.revenue_kes)}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                {kes(Math.round(m.driverush_kes))}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                {kes(Math.round(m.schools_kes))}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                {m.avg_school_cut === null ? "–" : kes(m.avg_school_cut)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Schools({ c }: { c: Conversion }) {
  if (c.schools.length === 0) {
    return (
      <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
        No school is live yet.
      </p>
    );
  }
  return (
    <Table aria-label="Schools ranked">
      <TableHeader>
        <TableRow>
          <TableHead className="w-8">#</TableHead>
          <TableHead>School</TableHead>
          <TableHead className="text-right">Students</TableHead>
          <TableHead className="text-right">Passes</TableHead>
          <TableHead className="text-right">Learners paid</TableHead>
          <TableHead className="text-right">DriveRush's cut</TableHead>
          <TableHead className="text-right">Deal</TableHead>
          <TableHead className="text-right">Last practice</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {c.schools.map((s, i) => (
          <TableRow key={s.school_id}>
            <TableCell className="text-ink-3 tabular-nums">{i + 1}</TableCell>
            <TableCell className="font-semibold whitespace-nowrap">
              <Link
                to={`/console/schools/${s.school_id}/reports`}
                prefetch="intent"
                className="underline-offset-2 hover:underline"
              >
                {s.name}
              </Link>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {s.students}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {s.passes}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              {kes(s.revenue_kes)}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              {kes(s.driverush_kes)}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              {kes(s.deal_kes)} a pass
            </TableCell>
            <TableCell className="text-right whitespace-nowrap text-ink-3">
              {sinceDay(s.last_active_at)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function ConsoleGrowth({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  const { conversion, months, period } = loaderData;
  return (
    <>
      <PageHeader
        title="Growth"
        description="How learners become paying ones: the funnel, where offers work, how buyers came, the money and the schools."
        actions={
          <FilterSelect
            param="period"
            label="Period"
            options={PERIODS}
            className="w-44"
          />
        }
      />
      <React.Suspense
        key={period}
        fallback={<Waiting label="Reading the funnel" />}
      >
        <Await resolve={conversion} errorElement={failed}>
          {(c) => (
            <div className="flex flex-col gap-10 sm:gap-12">
              <Section
                title="Converting"
                description={`Learners who signed up in the last ${c.days} days, and how far each got.`}
              >
                <FunnelBody c={c} />
              </Section>
              <div className="grid gap-x-8 gap-y-10 *:min-w-0 sm:gap-y-12 xl:grid-cols-2">
                <Section
                  title="Where offers work"
                  description={`Learners shown each offer in ${c.days} days, and who bought a pass within 7 days of first seeing it.`}
                >
                  <Surfaces c={c} />
                </Section>
                <Section
                  title="How buyers came"
                  description={`Passes paid in ${c.days} days, by how the buyer came to DriveRush.`}
                >
                  <Channels c={c} />
                </Section>
              </div>
            </div>
          )}
        </Await>
      </React.Suspense>

      <Section
        title="Money by month"
        description="The last 6 months: every pass paid, what DriveRush kept and what schools earned."
      >
        <React.Suspense fallback={<Waiting label="Reading the money" />}>
          <Await resolve={months} errorElement={failed}>
            {(m) => <MoneyBody months={m} />}
          </Await>
        </React.Suspense>
      </Section>

      <React.Suspense
        key={`schools-${period}`}
        fallback={<Waiting label="Reading the schools" />}
      >
        <Await resolve={conversion} errorElement={failed}>
          {(c) => (
            <Section
              title="Schools"
              description={`Live schools, best sellers in the last ${c.days} days first: current students, passes, money, DriveRush's cut and the deal in force.`}
            >
              <Schools c={c} />
            </Section>
          )}
        </Await>
      </React.Suspense>

      <Section
        title="Promotions"
        description="How often each promotion is seen is counted in PostHog only."
      >
        <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
          Open{" "}
          <a
            href={POSTHOG_EVENTS}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-rush underline-offset-2 hover:underline"
          >
            PostHog
          </a>{" "}
          and look at <code>promo_shown</code>, broken down by promo and place.
          The promotions themselves are on{" "}
          <Link
            to="/console/promos"
            className="font-semibold text-rush underline-offset-2 hover:underline"
          >
            Promotions
          </Link>
          .
        </p>
      </Section>
    </>
  );
}
