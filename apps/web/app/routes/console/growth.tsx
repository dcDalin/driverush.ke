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
import { Money } from "@workspace/ui/components/ui/money";
import { SkeletonGhost } from "@workspace/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import * as React from "react";
import { Await, data, Link } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { type BarSeries, GroupedBars } from "~/components/charts/grouped-bars";
import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { FilterSelect } from "~/components/list/filter-select";
import {
  type BuyerChannel,
  type Conversion,
  getConversion,
  getRevenueMonthsAll,
  type OfferSurfaceName,
  type RevenueMonthAll,
} from "~/database/console/growth";
import { countConsoleSchools } from "~/database/console/queries";
import { getRequestClient } from "~/lib/auth/require.server";
import { consoleGate, GATED } from "~/lib/console/gate.server";
import {
  CHANNEL_LABELS,
  funnelSteps,
  sayPercent,
  SURFACE_LABELS,
} from "~/lib/console/growth";
import { kenyaDates } from "~/lib/kenya-dates";
import { sinceDay } from "~/lib/progress/format";
import { InsightsPeriodSchema } from "~/schemas/console";

import type { Route } from "./+types/growth";

const POSTHOG_EVENTS = "https://us.posthog.com/project/755646/activity/explore";

const MONTH = kenyaDates({ month: "short", timeZone: "UTC" });
const MONTH_LONG = kenyaDates({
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
  // Not awaited: the page draws, the numbers stream in. Only the count of
  // schools past set-up is waited for (one quick count): the waiting
  // Schools table holds that many rows (owner, 2026-12-05).
  const conversion = getConversion(supabase, Number(period));
  const months = getRevenueMonthsAll(supabase, 6);
  for (const read of [conversion, months]) read.catch(() => undefined);
  const counts = await countConsoleSchools(supabase);
  return data(
    {
      period,
      conversion,
      months,
      liveSchools: counts.total - counts.setup,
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

/**
 * Typical figures for the parts drawn as ghosts while the real ones stream
 * (`SkeletonGhost`): the same steps, offers, ways in, months and as many
 * schools as are live, so each part waits in its real shape.
 */
function standInConversion(days: number, schools: number): Conversion {
  return {
    days,
    funnel: {
      signups: 1200,
      started: 900,
      offered: 600,
      checkout: 120,
      paid: 90,
      median_days_to_pay: 3,
    },
    surfaces: (Object.keys(SURFACE_LABELS) as OfferSurfaceName[]).map(
      (surface) => ({ surface, shown: 300, bought_7d: 20 }),
    ),
    channels: (Object.keys(CHANNEL_LABELS) as BuyerChannel[]).map(
      (channel) => ({ channel, buyers: 20, passes: 24, revenue_kes: 28800 }),
    ),
    campaigns: [],
    checkouts: { started: 120, paid: 90, waiting: 10, failed: 20 },
    schools: Array.from({ length: schools }, (_, i) => ({
      school_id: String(i),
      name: "A driving school",
      slug: "",
      status: "active",
      students: 40,
      passes: 12,
      revenue_kes: 14400,
      driverush_kes: 3600,
      deal_percent: 25,
      last_active_at: null,
    })),
  };
}

function standInMonths(): RevenueMonthAll[] {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const day = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1),
    );
    return {
      month: day.toISOString().slice(0, 10),
      own_passes: 40,
      school_passes: 60,
      revenue_kes: 120000,
      driverush_kes: 60000,
      schools_kes: 50000,
      avg_school_cut: 300,
    };
  });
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
              <Money>{kes(x.revenue_kes)}</Money>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Campaigns({ c }: { c: Conversion }) {
  if (c.campaigns.length === 0) {
    return (
      <p className="m-0 text-[14.5px] text-ink-3">
        No tagged sign-ups yet. Tag every ad's link with utm_source, utm_medium
        and utm_campaign.
      </p>
    );
  }
  return (
    <Table aria-label="Sign-ups by campaign">
      <TableHeader>
        <TableRow>
          <TableHead>Campaign</TableHead>
          <TableHead className="text-right">Sign-ups</TableHead>
          <TableHead className="text-right">Paid</TableHead>
          <TableHead className="text-right">Rate</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {c.campaigns.map((x) => (
          <TableRow key={`${x.source}:${x.campaign}`}>
            <TableCell className="min-w-44">
              <span className="block font-semibold">{x.campaign}</span>
              <span className="block text-[13px] text-ink-3">
                {x.source} · {CHANNEL_LABELS[x.channel]?.label ?? x.channel}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {x.signups}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {x.buyers}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {sayPercent(x.buyers, x.signups)}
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
            value={<Money>{kes(now.revenue_kes)}</Money>}
            note="this month, every pass"
          />
          <StatTile
            label="DriveRush earned"
            value={<Money>{kes(Math.round(now.driverush_kes))}</Money>}
            tone="good"
            note="own passes less Paystack's fee, plus each school's cut"
          />
          <StatTile
            label="Average school cut"
            value={
              now.avg_school_cut === null ? (
                "–"
              ) : (
                <Money>{kes(now.avg_school_cut)}</Money>
              )
            }
            note="DriveRush's cut of a school pass this month, on average"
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
        money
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
                <Money>{kes(m.revenue_kes)}</Money>
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                <Money>{kes(Math.round(m.driverush_kes))}</Money>
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                <Money>{kes(Math.round(m.schools_kes))}</Money>
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                {m.avg_school_cut === null ? (
                  "–"
                ) : (
                  <Money>{kes(m.avg_school_cut)}</Money>
                )}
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
              <Money>{kes(s.revenue_kes)}</Money>
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              <Money>{kes(s.driverush_kes)}</Money>
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              {s.deal_percent}% a pass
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

const CONVERSION = "flex flex-col gap-10 sm:gap-12";

/** Converting, then where offers work beside how buyers came. */
function ConversionSections({ c }: { c: Conversion }) {
  return (
    <>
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
        <Section
          title="Campaigns"
          description={`Sign-ups in ${c.days} days by the ad or tagged link that first brought them, and how many paid.`}
        >
          <Campaigns c={c} />
        </Section>
      </div>
    </>
  );
}

function SchoolsSection({ c }: { c: Conversion }) {
  return (
    <Section
      title="Schools"
      description={`Live schools, best sellers in the last ${c.days} days first: current students, passes, money, DriveRush's cut and the deal in force.`}
    >
      <Schools c={c} />
    </Section>
  );
}

export default function ConsoleGrowth({ loaderData }: Route.ComponentProps) {
  if ("gated" in loaderData) return null;
  const { conversion, months, period, liveSchools } = loaderData;
  const standIn = standInConversion(Number(period), liveSchools);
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
        fallback={
          <SkeletonGhost label="Reading the funnel" className={CONVERSION}>
            <ConversionSections c={standIn} />
          </SkeletonGhost>
        }
      >
        <Await resolve={conversion} errorElement={failed}>
          {(c) => (
            <div className={CONVERSION}>
              <ConversionSections c={c} />
            </div>
          )}
        </Await>
      </React.Suspense>

      <Section
        title="Money by month"
        description="The last 6 months: every pass paid, what DriveRush kept and what schools earned."
      >
        <React.Suspense
          fallback={
            <SkeletonGhost label="Reading the money">
              <MoneyBody months={standInMonths()} />
            </SkeletonGhost>
          }
        >
          <Await resolve={months} errorElement={failed}>
            {(m) => <MoneyBody months={m} />}
          </Await>
        </React.Suspense>
      </Section>

      <React.Suspense
        key={`schools-${period}`}
        fallback={
          <SkeletonGhost label="Reading the schools">
            <SchoolsSection c={standIn} />
          </SkeletonGhost>
        }
      >
        <Await resolve={conversion} errorElement={failed}>
          {(c) => <SchoolsSection c={c} />}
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
