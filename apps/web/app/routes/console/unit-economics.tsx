/**
 * `/console/economics`: unit economics, su only (owner, 2026-12-10: "we want
 * to obsess over our unit economics so we can properly grow"). Two kinds of
 * customer, never only blended: learners who buy DriveRush's own pass, and
 * driving schools (the school is the account). For each: MRR and ARR, ARPA,
 * ACV, churn (a learner's split into graduated and lost), LTV, CAC, payback,
 * margin and the ratios against the su's targets (LTV:CAC 6×, the ACV rule
 * 50% to 75%), where the money leaks, 12 months of trends, insights,
 * channels, cohorts, personas from behaviour, a what-if and the spend the su
 * types in. Every figure has an "i" that says what it is and how it was
 * counted, with this window's numbers.
 *
 * Filters live in the address (window, channel, school, pricing, the grace
 * before a lapse counts, the lifetime cap, how shared spend is split); the
 * view is `?view=` (overview, learners, schools). Reads stream in
 * (`su_unit_economics`, `su_unit_economics_breakdown`,
 * `su_customer_personas`, the spend). Changes are modal routes over the page
 * (`economics/spend/new`, `spend/:entryId`, `spend/:entryId/delete`,
 * `categories`, `targets`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CloseIcon,
  PlusIcon,
  SettingsIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Input } from "@workspace/ui/components/ui/input";
import {
  SkeletonGhost,
  SkeletonRows,
} from "@workspace/ui/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/ui/tabs";
import * as React from "react";
import {
  data,
  Link,
  Outlet,
  type ShouldRevalidateFunctionArgs,
  useLocation,
} from "react-router";

import {
  Bleed,
  CategoryCount,
  ChannelTable,
  Cohorts,
  HowWeCount,
  Insights,
  MrrBand,
  PersonaCards,
  SchoolTable,
  Scorecard,
  SegmentTiles,
  SpendTable,
  Trends,
  Verdicts,
  WhatIfPanel,
} from "~/components/console/economics-panels";
import { PageHeader, Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { FilterSelect } from "~/components/list/filter-select";
import { NothingHere } from "~/components/school/signed-out";
import {
  type Breakdown,
  type EconFilters,
  getCustomerPersonas,
  getEconomicsBreakdown,
  getUnitEconomics,
  listCostCategories,
  listCostEntries,
  type Segment,
  type UnitEconomics,
} from "~/database/console/unit-economics";
import { getRequestClient, requireStaff } from "~/lib/auth/require.server";
import { consoleAction } from "~/lib/console/action.server";
import {
  type Figures,
  figuresOf,
  sayRange,
  SEGMENT_SAID,
} from "~/lib/console/economics-figures";
import { consoleGateOf, GATED } from "~/lib/console/gate.server";
import {
  channelMetrics,
  economicsWindow,
  insightsFrom,
} from "~/lib/console/unit-economics";
import { kenyaToday } from "~/lib/payments/deal";
import { type Settled, stream } from "~/lib/stream";
import { useListParams } from "~/lib/ui/use-list-params";
import { useTabParam } from "~/lib/ui/use-tab-param";
import { UnitEconomicsFiltersSchema } from "~/schemas/console";

import type { Route } from "./+types/unit-economics";

export const ECONOMICS = "/console/economics";

export function meta() {
  return [
    { title: "Unit economics | Console | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function loader({
  request,
  url,
  context: router,
}: Route.LoaderArgs) {
  const { supabase, headers } = await getRequestClient(request);
  const gate = consoleGateOf(router);
  if (!gate.ok) return data(GATED, { headers });
  if (!gate.su) return data({ su: false as const }, { headers });
  const f = UnitEconomicsFiltersSchema.parse(
    Object.fromEntries(url.searchParams),
  );
  const win = economicsWindow(f, kenyaToday());
  const filters: EconFilters = {
    from: win.from,
    to: win.to,
    channel: f.channel,
    school: f.school,
    pricing: f.pricing,
    grace: Number(f.grace),
    alloc: f.alloc,
  };
  // Nothing awaited: the page's frame draws, each part streams in.
  return data(
    {
      su: true as const,
      f,
      win,
      cap: Number(f.cap),
      economics: stream(getUnitEconomics(supabase, filters)),
      breakdown: stream(getEconomicsBreakdown(supabase, filters)),
      personas: stream(getCustomerPersonas(supabase, filters)),
      spend: stream(
        Promise.all([
          listCostEntries(supabase, win.from, win.to),
          listCostCategories(supabase),
        ]).then(([entries, categories]) => ({ entries, categories })),
      ),
    },
    { headers },
  );
}

/** The address's filters without the view (a tab switch reads nothing). */
function withoutView(search: string) {
  const p = new URLSearchParams(search);
  p.delete("view");
  return p.toString();
}

/**
 * The figures read again when a filter changes or a change is saved; not
 * for a tab switch (`?view=`) or a modal opening over the page.
 */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.href === nextUrl.href)
    return defaultShouldRevalidate;
  return withoutView(currentUrl.search) !== withoutView(nextUrl.search);
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  return consoleAction(staff, await request.formData());
}

// ── Filters ─────────────────────────────────────────────────────────────

const PERIODS = [
  { value: "all", label: "Last 90 days" },
  { value: "30", label: "Last 30 days" },
  { value: "180", label: "Last 6 months" },
  { value: "365", label: "Last 12 months" },
  { value: "ever", label: "All time" },
] as const;
const CHANNELS = [
  { value: "all", label: "Every channel" },
  { value: "ads_meta", label: "Meta ads" },
  { value: "ads_tiktok", label: "TikTok ads" },
  { value: "campaign", label: "Tagged links" },
  { value: "friend", label: "A friend's invite" },
  { value: "direct", label: "Direct" },
] as const;
const PRICING = [
  { value: "all", label: "Any price" },
  { value: "list", label: "List price only" },
  { value: "offer", label: "Offers only" },
] as const;
const GRACE = [
  { value: "all", label: "Lapsed after 14 days" },
  { value: "7", label: "Lapsed after 7 days" },
  { value: "30", label: "Lapsed after 30 days" },
] as const;
const CAP = [
  { value: "all", label: "Life capped at 24 months" },
  { value: "12", label: "Life capped at 12 months" },
  { value: "36", label: "Life capped at 36 months" },
] as const;
const ALLOC = [
  { value: "all", label: "Shared spend by new accounts" },
  { value: "revenue", label: "Shared spend by revenue" },
  { value: "none", label: "Shared spend not split" },
] as const;

function Filters({
  custom,
  from,
  to,
}: {
  custom: boolean;
  from: string;
  to: string;
}) {
  const { searchParams, setParams } = useListParams();
  const [range, setRange] = React.useState({ from, to });
  React.useEffect(() => setRange({ from, to }), [from, to]);
  const any = [
    "period",
    "from",
    "to",
    "channel",
    "school",
    "pricing",
    "grace",
    "cap",
    "alloc",
  ].some((k) => searchParams.has(k));
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {custom ? (
          <Button
            type="button"
            variant="paper"
            className="justify-between"
            onClick={() => setParams({ from: null, to: null })}
          >
            Custom range
            <Icon icon={CloseIcon} size={14} />
          </Button>
        ) : (
          <FilterSelect param="period" label="Window" options={PERIODS} />
        )}
        <FilterSelect param="channel" label="Channel" options={CHANNELS} />
        <FilterSelect param="pricing" label="Price paid" options={PRICING} />
        <FilterSelect
          param="grace"
          label="When a learner counts as gone"
          options={GRACE}
        />
        <FilterSelect param="cap" label="Lifetime cap" options={CAP} />
        <FilterSelect param="alloc" label="Shared spend" options={ALLOC} />
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (range.from && range.to && range.from <= range.to) {
            setParams({ from: range.from, to: range.to, period: null });
          }
        }}
      >
        <label className="flex flex-col gap-1 text-[12px] text-ink-3">
          From
          <Input
            type="date"
            value={range.from}
            max={range.to}
            onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
            className="w-40"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-ink-3">
          To
          <Input
            type="date"
            value={range.to}
            min={range.from}
            onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
            className="w-40"
          />
        </label>
        <Button type="submit" variant="paper">
          Use these days
        </Button>
        {any ? (
          <Button
            type="button"
            variant="quiet"
            onClick={() =>
              setParams({
                period: null,
                from: null,
                to: null,
                channel: null,
                school: null,
                pricing: null,
                grace: null,
                cap: null,
                alloc: null,
              })
            }
          >
            Reset filters
          </Button>
        ) : null}
      </form>
    </div>
  );
}

// ── Stand-ins while the figures stream ──────────────────────────────────

function standInWindow(from: string, to: string) {
  const mv = {
    new: 4000,
    reactivated: 600,
    expansion: 900,
    contraction: 300,
    churned: 2400,
  };
  const base = {
    mrr_start: 20000,
    mrr_end: 22000,
    accounts_start: 18,
    accounts_end: 20,
    movements: mv,
    revenue: 60000,
    passes_sold: 50,
    new_accounts: 20,
    acq_own: 8000,
    acq_shared: 2000,
    run_own: 1000,
    run_shared: 3000,
    cash: {
      at_list: 70000,
      offer_lost: 4000,
      paid: 66000,
      school_share: 0,
      refunds: 1200,
      refund_count: 1,
      fees: 1800,
    },
    abandoned: { people: 6, checkouts: 8, kes: 9600 },
  };
  return {
    from,
    to,
    days: 90,
    elapsed_days: 90,
    split: {
      by: "accounts" as const,
      acquisition_learners: 0.7,
      running_learners: 0.6,
    },
    shared: { acquisition: 2000, running: 3000 },
    learners: {
      ...base,
      fees: 1800,
      offer_passes: 6,
      long_passes: 4,
      paid_new_accounts: 12,
      signups: 300,
      paid_spend: 7000,
      endings: {
        decided: 30,
        pending: 4,
        decided_months: 30,
        renewed: 12,
        renewed_list: 10,
        churned: 18,
        graduated: 8,
        offer_decided: 4,
        offer_renewed_list: 1,
      },
    },
    schools: {
      ...base,
      lost_accounts: 1,
      retained_mrr: 18000,
      code_joined_passes: 6,
      self_enrol_kes: 1164,
      new_learners: 30,
      handed_over: 2,
      lost: [],
    },
  };
}

function standIn(from: string, to: string): UnitEconomics {
  const w = standInWindow(from, to);
  const now = new Date();
  return {
    now: w,
    before: w,
    months: Array.from({ length: 12 }, (_, i) => ({
      ...w,
      month: new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1),
      )
        .toISOString()
        .slice(0, 10),
    })),
    targets: [],
    first_paid_at: null,
  };
}

function Ghost({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <SkeletonGhost label={label} className="flex flex-col gap-10 sm:gap-12">
      {children}
    </SkeletonGhost>
  );
}

// ── The page ────────────────────────────────────────────────────────────

const VIEWS = ["overview", "learners", "schools"] as const;

export default function UnitEconomicsPage({
  loaderData,
}: Route.ComponentProps) {
  const { search } = useLocation();
  const [view, setView] = useTabParam(VIEWS, "overview", "view");
  if ("gated" in loaderData) return null;
  if (!loaderData.su) {
    return (
      <NothingHere
        title="Su only"
        body="Only a DriveRush su sees unit economics and the spend behind them."
      />
    );
  }
  const { f, win, cap, economics, breakdown, personas, spend } = loaderData;
  const to = (path: string) => `${path}${search}`;
  // The figures change with the filters, not with the view.
  const key = withoutView(search);
  const ghost = figuresOf(standIn(win.from, win.to), cap);

  const body = (fig: Figures, b: Breakdown | null) => (
    <Body fig={fig} b={b} view={view} to={to} />
  );

  return (
    <>
      <PageHeader
        title="Unit economics"
        description={`What each kind of customer earns, how long it stays, what it costs to win, and whether the ratios hold. ${sayRange(win.from, win.to)}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="paper">
              <Link to={to(`${ECONOMICS}/targets`)} preventScrollReset>
                <Icon icon={SettingsIcon} size={18} />
                Targets
              </Link>
            </Button>
            <Button asChild variant="rush">
              <Link to={to(`${ECONOMICS}/spend/new`)} preventScrollReset>
                <Icon icon={PlusIcon} size={18} />
                Add spend
              </Link>
            </Button>
          </div>
        }
      >
        <Filters custom={win.custom} from={win.from} to={win.to} />
        {f.school ? (
          <SchoolChip breakdown={breakdown} schoolId={f.school} />
        ) : null}
      </PageHeader>

      <Tabs value={view} onValueChange={setView}>
        <TabsList aria-label="Which customers">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="learners">Learners</TabsTrigger>
          <TabsTrigger value="schools">Driving schools</TabsTrigger>
        </TabsList>
      </Tabs>

      <Streamed
        key={key}
        resolve={economics}
        fallback={
          <Ghost label="Counting the economics">{body(ghost, null)}</Ghost>
        }
      >
        {(u) => {
          const fig = figuresOf(u, cap);
          return (
            <Streamed
              resolve={breakdown}
              fallback={body(fig, null)}
              error={body(fig, null)}
            >
              {(b) => body(fig, b)}
            </Streamed>
          );
        }}
      </Streamed>

      {view === "learners" ? (
        <Section
          title="Personas"
          description="Learners who signed up in the window, grouped by what they did (never by what they told us). The first rule that fits wins."
        >
          <Streamed
            key={`p-${key}`}
            resolve={personas}
            fallback={<SkeletonRows rows={3} />}
          >
            {(p) => <PersonaCards p={p} />}
          </Streamed>
        </Section>
      ) : null}

      <Section
        title="Spend"
        description="What the su typed in, counted by day: an entry over a month adds a 30th each day, so any window takes its fair part."
        actions={
          <Button asChild variant="paper" size="sm">
            <Link to={to(`${ECONOMICS}/categories`)} preventScrollReset>
              Categories
            </Link>
          </Button>
        }
      >
        <Streamed
          key={`s-${key}`}
          resolve={spend}
          fallback={<SkeletonRows rows={4} />}
        >
          {(s) => (
            <div className="flex flex-col gap-2">
              <CategoryCount categories={s.categories} />
              <SpendTable entries={s.entries} linkTo={to} />
            </div>
          )}
        </Streamed>
      </Section>

      <Streamed
        key={`h-${key}`}
        resolve={economics}
        fallback={null}
        error={null}
      >
        {(u) => (
          <Section title="How we count">
            <HowWeCount split={u.now.split} />
          </Section>
        )}
      </Streamed>

      <Outlet />
    </>
  );
}

function SchoolChip({
  breakdown,
  schoolId,
}: {
  breakdown: Promise<Settled<Breakdown>>;
  schoolId: string;
}) {
  const { setParams } = useListParams();
  return (
    <div className="flex">
      <Button
        type="button"
        variant="paper"
        size="sm"
        className="rounded-full"
        onClick={() => setParams({ school: null })}
      >
        <Streamed resolve={breakdown} fallback="One school" error="One school">
          {(b) =>
            b.schools.find((s) => s.school_id === schoolId)?.name ??
            "One school"
          }
        </Streamed>
        <Icon icon={CloseIcon} size={14} />
      </Button>
    </div>
  );
}

function Body({
  fig,
  b,
  view,
  to,
}: {
  fig: Figures;
  b: Breakdown | null;
  view: (typeof VIEWS)[number];
  to: (path: string) => string;
}) {
  const channels = b ? channelMetrics(b, fig.now.learners, fig.cap) : [];
  const insights = insightsFrom({
    w: fig.u.now,
    learners: fig.now.learners,
    schools: fig.now.schools,
    targets: fig.u.targets,
    channels,
  });
  const targetsTo = to(`${ECONOMICS}/targets`);
  const only: Segment | undefined = view === "overview" ? undefined : view;
  const segs: Segment[] = only ? [only] : ["learners", "schools"];
  const shown = only
    ? insights.filter((i) => i.segment === only || i.segment === "all")
    : insights;
  const onlyTo = (schoolId: string) => {
    const p = new URLSearchParams(to("").replace(/^\?/, ""));
    p.set("school", schoolId);
    return `${ECONOMICS}?${p.toString()}`;
  };

  return (
    <div className="flex flex-col gap-10 sm:gap-12">
      {view === "overview" ? (
        <Section
          title="The verdict"
          description="Each kind of customer's LTV against what it costs to win, against the target."
        >
          <Verdicts f={fig} />
        </Section>
      ) : null}

      <Section
        title="MRR and ARR"
        description="Money from passes running at the window's end, a month, and how it moved each month: new, back after a gap, grown above the line; shrunk and left below it."
      >
        <MrrBand f={fig} only={only} />
      </Section>

      <div
        className={
          view === "overview"
            ? "grid gap-x-8 gap-y-10 *:min-w-0 xl:grid-cols-2"
            : "contents"
        }
      >
        {segs.map((s) => (
          <Section
            key={s}
            title={SEGMENT_SAID[s].title}
            description={SEGMENT_SAID[s].who}
          >
            <SegmentTiles f={fig} segment={s} wide={!!only} />
          </Section>
        ))}
      </div>

      <Section
        title="Ratios against the targets"
        description="Green is met, amber is between the floor and the target, red is bleeding. The owner's rules: CAC at most a sixth of LTV, and CAC about 50% to 75% of ACV."
      >
        <div
          className={
            view === "overview"
              ? "grid gap-4 *:min-w-0 xl:grid-cols-2"
              : "contents"
          }
        >
          {segs.map((s) => (
            <Scorecard key={s} f={fig} segment={s} targetsTo={targetsTo} />
          ))}
        </div>
      </Section>

      <Section
        title="Where we bleed"
        description="From what the window's passes would bring at list price down to what DriveRush keeps, then the leaks to fix, biggest first."
      >
        <div
          className={
            view === "overview"
              ? "grid gap-x-8 gap-y-6 *:min-w-0 xl:grid-cols-2"
              : "contents"
          }
        >
          {segs.map((s) => (
            <Bleed key={s} f={fig} segment={s} />
          ))}
        </div>
      </Section>

      <Section
        title="Insights"
        description="What the figures say to do, bleeding first."
      >
        <Insights insights={shown} />
      </Section>

      <Section
        title="Trends"
        description="The last 12 months, a month at a time (the current month so far)."
      >
        <Trends f={fig} only={only} />
      </Section>

      {view === "learners" ? (
        <>
          <Section
            title="Channels"
            description="How learners first came, what each channel cost (spend categories with that channel) and what its payers are worth."
          >
            {b ? <ChannelTable rows={channels} /> : <SkeletonRows rows={5} />}
          </Section>
          <Section
            title="Cohorts"
            description="Learners by the month they first paid: the share still paying each month after (a pass running a month on, give or take 2 days), and what each has earned DriveRush so far."
          >
            {b ? (
              <Cohorts cohorts={b.cohorts.learners} segment="learners" />
            ) : (
              <SkeletonRows rows={6} />
            )}
          </Section>
        </>
      ) : null}

      {view === "schools" ? (
        <>
          <Section
            title="Schools"
            description="Every school that has earned, by MRR: its trend over the window, ACV, payers, the share of passes from learners who joined by its code, and its deal."
          >
            {b ? (
              <SchoolTable b={b} onlyTo={onlyTo} />
            ) : (
              <SkeletonRows rows={6} />
            )}
          </Section>
          <Section
            title="Cohorts"
            description="Schools by the month they first earned: the share still earning each month after."
          >
            {b ? (
              <Cohorts cohorts={b.cohorts.schools} segment="schools" />
            ) : (
              <SkeletonRows rows={6} />
            )}
          </Section>
        </>
      ) : null}

      {only ? (
        <Section
          title="What if"
          description={`Slide ARPA, churn, margin and CAC for ${SEGMENT_SAID[only].title.toLowerCase()} and watch the ratios move against the targets.`}
        >
          <WhatIfPanel f={fig} segment={only} />
        </Section>
      ) : null}
    </div>
  );
}
