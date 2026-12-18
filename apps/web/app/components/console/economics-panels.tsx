/**
 * The parts of `/console/economics` (owner, 2026-12-10: unit economics per
 * customer category, every unit explained in place, where we bleed and how
 * to grow). Each takes figures already worked out by
 * `~/lib/console/unit-economics` from the database's raw counts; nothing
 * here counts money itself.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronDownIcon,
  DeleteIcon,
  EditIcon,
  WarningIcon,
} from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/ui/collapsible";
import { Money } from "@workspace/ui/components/ui/money";
import { Slider } from "@workspace/ui/components/ui/slider";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/ui/table";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { CohortGrid } from "~/components/charts/cohort-grid";
import {
  type MovementMonth,
  MrrMovements,
} from "~/components/charts/mrr-movements";
import { RatioGauge } from "~/components/charts/ratio-gauge";
import type { TrendPoint, TrendSeries } from "~/components/charts/trend-lines";
import { Waterfall } from "~/components/charts/waterfall";
import { MetricInfo } from "~/components/console/metric-info";
import { StatTile } from "~/components/console/shell";
import type {
  Breakdown,
  Cohort,
  CostCategory,
  CostEntry,
  EconWindow,
  PersonaFigures,
  Personas,
  Segment,
} from "~/database/console/unit-economics";
import {
  type Figures,
  sayDay,
  sayRange,
  SEGMENT_SAID,
} from "~/lib/console/economics-figures";
import {
  bridge,
  CHANNEL_SAID,
  type ChannelMetrics,
  type Insight,
  kes,
  kesShort,
  mainCourse,
  type MetricId,
  METRICS,
  months as monthsSaid,
  pct,
  PERSONA_COPY,
  plugIn,
  schoolTiers,
  scorecard,
  type SegmentMetrics,
  TARGET_LABELS,
  targetFor,
  TIER_COPY,
  times,
  type Tone,
  toneFor,
  topChannel,
  valueFor,
  whatIf,
} from "~/lib/console/unit-economics";
import { kenyaDates } from "~/lib/kenya-dates";

const TrendLines = React.lazy(() => import("~/components/charts/trend-lines"));

const MONTH = kenyaDates({ month: "short", timeZone: "UTC" });
const MONTH_LONG = kenyaDates({
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

// ── Small parts ─────────────────────────────────────────────────────────

const TONE_WORD: Record<Tone, string> = {
  good: "Met",
  warn: "Close",
  bad: "Bleeding",
  none: "No figure yet",
};
const TONE_TEXT: Record<Tone, string> = {
  good: "text-success-strong",
  warn: "text-warning-strong",
  bad: "text-danger-strong",
  none: "text-ink-3",
};

function tileTone(t: Tone): "neutral" | "good" | "warn" | "bad" {
  return t === "none" ? "neutral" : t;
}

/** "▲ from KES 1,200" against the window before, coloured by which way is good. */
function Change({
  now,
  was,
  say,
  better = "up",
}: {
  now: number | null;
  was: number | null;
  say: (n: number | null) => string;
  better?: "up" | "down";
}) {
  if (
    now === null ||
    was === null ||
    !Number.isFinite(now) ||
    !Number.isFinite(was)
  )
    return null;
  if (Math.abs(now - was) < 1e-9) {
    return <span className="text-ink-3">Same as the window before</span>;
  }
  const up = now > was;
  const good = better === "up" ? up : !up;
  return (
    <span className={good ? "text-success-strong" : "text-danger-strong"}>
      {up ? "▲" : "▼"} from {say === kes ? <Money>{say(was)}</Money> : say(was)}
    </span>
  );
}

function Info({ id, m }: { id: MetricId; m: SegmentMetrics }) {
  return <MetricInfo info={METRICS[id]} plugged={plugIn(id, m)} />;
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="m-0 rounded-3xl bg-paper-2/60 px-6 py-6 text-[14px] text-ink-3">
      {children}
    </p>
  );
}

// ── The verdict, one line per category ──────────────────────────────────

export function Verdicts({ f }: { f: Figures }) {
  const line = (m: SegmentMetrics) => {
    const t = targetFor(f.u.targets, m.segment, "ltv_cac");
    const tone = toneFor(m.ltvCac, t);
    const who = m.segment === "learners" ? "A learner" : "A school";
    return (
      <p
        key={m.segment}
        className="m-0 flex items-start gap-3 text-[15px] leading-snug"
      >
        <span
          className={cn(
            "mt-1.5 size-2.5 shrink-0 rounded-full",
            tone === "good"
              ? "bg-success-strong"
              : tone === "warn"
                ? "bg-warning-strong"
                : tone === "bad"
                  ? "bg-danger-strong"
                  : "bg-ink-3",
          )}
          aria-hidden
        />
        <span>
          <span className="font-semibold">
            {SEGMENT_SAID[m.segment].title}.
          </span>{" "}
          {m.ltv === null ? (
            `${who}: not enough paid yet to say.`
          ) : !m.cac ? (
            <>
              {who} brings{" "}
              <b>
                <Money>{kes(m.ltv)}</Money>
              </b>{" "}
              over its life; nothing spent to win one in this window.
            </>
          ) : (
            <>
              {who} brings{" "}
              <b>
                <Money>{kes(m.ltv)}</Money>
              </b>{" "}
              and costs{" "}
              <b>
                <Money>{kes(m.cac)}</Money>
              </b>{" "}
              to win: <b className={TONE_TEXT[tone]}>{times(m.ltvCac)}</b>
              {t ? `, target ${times(t.target)}` : ""}.{" "}
              <span className="text-ink-3">({TONE_WORD[tone]})</span>
            </>
          )}
        </span>
      </p>
    );
  };
  return (
    <div className="flex flex-col gap-2 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
      {line(f.now.learners)}
      {line(f.now.schools)}
    </div>
  );
}

// ── MRR and ARR ─────────────────────────────────────────────────────────

function movementMonths(f: Figures, only?: Segment): MovementMonth[] {
  return f.months.map(({ month, w }) => {
    const segs: Segment[] = only ? [only] : ["learners", "schools"];
    const sum = (k: keyof EconWindow["learners"]["movements"]) =>
      Math.round(segs.reduce((n, s) => n + w[s].movements[k], 0));
    return {
      key: month,
      short: MONTH.format(day(month)),
      long: MONTH_LONG.format(day(month)),
      new: sum("new"),
      reactivated: sum("reactivated"),
      expansion: sum("expansion"),
      contraction: sum("contraction"),
      churned: sum("churned"),
    };
  });
}

export function MrrBand({ f, only }: { f: Figures; only?: Segment }) {
  const segs: Segment[] = only ? [only] : ["learners", "schools"];
  const mrr = segs.reduce((n, s) => n + f.now[s].mrr, 0);
  const wasMrr = segs.reduce((n, s) => n + f.before[s].mrr, 0);
  const net = segs.reduce((n, s) => n + f.now[s].netNewMrr, 0);
  const mv = segs.map((s) => f.u.now[s].movements);
  const gained = mv.reduce(
    (n, m) => n + m.new + m.reactivated + m.expansion,
    0,
  );
  const lost = mv.reduce((n, m) => n + m.contraction + m.churned, 0);
  const quick = lost > 0 ? gained / lost : null;
  const pick = f.now[only ?? "learners"];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="MRR"
          value={<Money>{kes(mrr)}</Money>}
          note={
            only ? (
              <Change now={mrr} was={wasMrr} say={kes} />
            ) : (
              <>
                <Money>{kesShort(f.now.learners.mrr)}</Money> learners ·{" "}
                <Money>{kesShort(f.now.schools.mrr)}</Money> schools
              </>
            )
          }
          info={
            <MetricInfo
              info={METRICS.mrr}
              plugged={
                only
                  ? plugIn("mrr", pick)
                  : `${kes(f.now.learners.mrr)} learners + ${kes(f.now.schools.mrr)} schools = ${kes(mrr)}`
              }
            />
          }
        />
        <StatTile
          label="ARR (run rate)"
          value={<Money>{kesShort(mrr * 12)}</Money>}
          note="MRR × 12, not money booked"
          info={
            <MetricInfo
              info={METRICS.arr}
              plugged={`${kes(mrr)} × 12 = ${kes(mrr * 12)}`}
            />
          }
        />
        <StatTile
          label="Net new MRR"
          value={
            <Money>{`${net >= 0 ? "+" : "−"}${kes(Math.abs(net))}`}</Money>
          }
          tone={net > 0 ? "good" : net < 0 ? "bad" : "neutral"}
          note={
            <>
              <Money>{kes(gained)}</Money> in, <Money>{kes(lost)}</Money> out
            </>
          }
          info={
            <MetricInfo
              info={METRICS.net_new_mrr}
              plugged={`${kes(gained)} − ${kes(lost)} = ${kes(net)}`}
            />
          }
        />
        <StatTile
          label="Quick ratio"
          value={times(quick)}
          tone={
            quick === null
              ? "neutral"
              : quick >= 4
                ? "good"
                : quick >= 1
                  ? "warn"
                  : "bad"
          }
          note="MRR gained for each shilling lost"
          info={
            <MetricInfo
              info={METRICS.quick_ratio}
              plugged={`${kes(gained)} ÷ ${kes(lost)} = ${times(quick)}`}
            />
          }
        />
      </div>
      <MrrMovements months={movementMonths(f, only)} format={kesShort} />
    </div>
  );
}

// ── The tiles for one category ──────────────────────────────────────────

export function SegmentTiles({
  f,
  segment,
  wide = false,
}: {
  f: Figures;
  segment: Segment;
  /** The category's own view: more tiles a row on a wide screen. */
  wide?: boolean;
}) {
  const m = f.now[segment];
  const was = f.before[segment];
  const t = (metric: string) =>
    toneFor(valueFor(m, metric), targetFor(f.u.targets, segment, metric));
  const learners = segment === "learners";
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:gap-4",
        wide && "md:grid-cols-3 xl:grid-cols-4",
      )}
    >
      <StatTile
        label="ARPA"
        value={<Money>{kes(m.arpa)}</Money>}
        note={<Change now={m.arpa} was={was.arpa} say={kes} />}
        info={<Info id="arpa" m={m} />}
      />
      <StatTile
        label="ACV"
        value={<Money>{kes(m.acv)}</Money>}
        note={
          learners
            ? "first-year value of a learner"
            : "a school's year at today's pace"
        }
        info={<Info id="acv" m={m} />}
      />
      <StatTile
        label="Churn a month"
        value={pct(m.churn, 1)}
        tone={learners ? tileTone(t("lost_churn")) : "neutral"}
        note={
          learners ? (
            m.churn === null ? (
              "No pass has ended yet"
            ) : (
              <>
                {pct(m.lostChurn, 1)} lost · {pct(m.graduatedShare)} of leavers
                graduated{m.tooEarly ? " · few endings yet" : ""}
              </>
            )
          ) : (
            <Change
              now={m.churn}
              was={was.churn}
              say={(n) => pct(n, 1)}
              better="down"
            />
          )
        }
        info={<Info id={learners ? "lost_churn" : "churn"} m={m} />}
      />
      <StatTile
        label="LTV"
        value={<Money>{kes(m.ltv)}</Money>}
        note={
          m.lifetime === null
            ? "needs an ended pass"
            : `${monthsSaid(m.lifetime)} of life${m.capped ? " (the cap)" : ""}`
        }
        info={<Info id="ltv" m={m} />}
      />
      <StatTile
        label="CAC"
        value={<Money>{kes(m.cac)}</Money>}
        note={
          m.acquisition === 0 ? (
            "no spend typed in for this window"
          ) : m.newAccounts === 0 ? (
            "no new accounts in the window"
          ) : learners ? (
            <>
              paid ads: <Money>{kes(m.paidCac)}</Money> · per sign-up{" "}
              <Money>{kes(m.costPerSignup)}</Money>
            </>
          ) : (
            <>
              <Money>{kes(m.acquisition)}</Money> over {m.newAccounts} new
            </>
          )
        }
        info={<Info id="cac" m={m} />}
      />
      <StatTile
        label="LTV : CAC"
        value={times(m.ltvCac)}
        tone={tileTone(t("ltv_cac"))}
        note={
          m.maxCac === null ? (
            "needs spend and LTV"
          ) : (
            <>
              can afford <Money>{kes(m.maxCac)}</Money> a{" "}
              {SEGMENT_SAID[segment].one}
            </>
          )
        }
        info={<Info id="ltv_cac" m={m} />}
      />
      <StatTile
        label="CAC ÷ ACV"
        value={pct(m.cacAcv)}
        tone={tileTone(t("cac_acv"))}
        note={
          m.acvBand ? (
            <>
              rule: <Money>{kes(m.acvBand[0])}</Money> to{" "}
              <Money>{kes(m.acvBand[1])}</Money>
            </>
          ) : (
            "the ACV rule: 50% to 75%"
          )
        }
        info={<Info id="cac_acv" m={m} />}
      />
      <StatTile
        label="Payback"
        value={monthsSaid(m.payback)}
        tone={tileTone(t("payback_months"))}
        note={
          m.lifetime !== null && m.payback !== null && m.payback > m.lifetime
            ? "longer than they stay"
            : "to earn back the CAC"
        }
        info={<Info id="payback" m={m} />}
      />
      <StatTile
        label="Gross margin"
        value={pct(m.grossMargin)}
        tone={tileTone(t("gross_margin"))}
        note={
          <Change
            now={m.grossMargin}
            was={was.grossMargin}
            say={(n) => pct(n)}
          />
        }
        info={<Info id="gross_margin" m={m} />}
      />
      <StatTile
        label="Contribution"
        value={<Money>{kes(m.contribution)}</Money>}
        tone={
          m.contribution === null
            ? "neutral"
            : m.contribution > 0
              ? "good"
              : "bad"
        }
        note="LTV − CAC, a new account"
        info={<Info id="contribution" m={m} />}
      />
      {learners ? (
        <StatTile
          label="Renewed"
          value={pct(m.renewalRate)}
          note={`${f.u.now.learners.endings.renewed} of ${f.u.now.learners.endings.decided} passes that ended`}
          info={<Info id="lifetime" m={m} />}
        />
      ) : (
        <StatTile
          label="NRR"
          value={pct(m.nrr)}
          tone={tileTone(t("nrr"))}
          note={`${f.u.now.schools.lost_accounts} school${f.u.now.schools.lost_accounts === 1 ? "" : "s"} stopped earning`}
          info={<Info id="nrr" m={m} />}
        />
      )}
      <StatTile
        label="Paying now"
        value={m.accounts}
        note={
          <Change
            now={m.accounts}
            was={was.accounts}
            say={(n) => String(n ?? "–")}
          />
        }
        info={<Info id="mrr" m={m} />}
      />
    </div>
  );
}

// ── Ratios against their targets ───────────────────────────────────────

export function Scorecard({
  f,
  segment,
  targetsTo,
}: {
  f: Figures;
  segment: Segment;
  targetsTo: string;
}) {
  const m = f.now[segment];
  const rows = scorecard(m, f.u.targets);
  const one = SEGMENT_SAID[segment].one;
  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
      <p className="m-0 flex items-center justify-between gap-2 text-[14px] font-semibold">
        {SEGMENT_SAID[segment].title}
        <Link
          to={targetsTo}
          preventScrollReset
          className="text-[13px] font-medium text-ink-3 underline-offset-4 hover:underline"
        >
          Edit targets
        </Link>
      </p>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {rows.map((r) => {
          const said = TARGET_LABELS[r.target.metric];
          if (!said) return null;
          const lower = r.target.direction === "lower";
          const band =
            r.target.low !== null
              ? `${said.say(r.target.low)} to ${said.say(r.target.target)}`
              : `${lower ? "at most" : "at least"} ${said.say(r.target.target)}`;
          return (
            <li key={r.target.metric} className="flex flex-col gap-1.5">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-[14px] font-medium" title={said.rule}>
                  {said.label}
                </span>
                <span className="text-[14px] tabular-nums">
                  <b className={TONE_TEXT[r.tone]}>
                    {r.value === null ? "–" : said.say(r.value)}
                  </b>{" "}
                  <span className="text-ink-3">· target {band}</span>{" "}
                  <span
                    className={cn(
                      "text-[12px] font-semibold",
                      TONE_TEXT[r.tone],
                    )}
                  >
                    {r.under ? "Room to spend" : TONE_WORD[r.tone]}
                  </span>
                </span>
              </span>
              <RatioGauge
                value={r.value}
                target={r.target.target}
                floor={r.target.floor}
                low={r.target.low}
                direction={r.target.direction}
                tone={r.tone}
              />
              <span className="text-[12.5px] leading-snug text-ink-3">
                {said.rule}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="rounded-2xl bg-paper-2 px-4 py-3 text-[14px] leading-snug">
        <b>What we can afford.</b>{" "}
        {m.maxCac === null ? (
          `Needs an LTV first: a ${one}'s life and margin.`
        ) : (
          <>
            Up to{" "}
            <b>
              <Money>{kes(m.maxCac)}</Money>
            </b>{" "}
            to win a {one} (LTV ÷{" "}
            {targetFor(f.u.targets, segment, "ltv_cac")?.target ?? 6})
            {m.acvBand ? (
              <>
                ; the ACV rule says{" "}
                <b>
                  <Money>{kes(m.acvBand[0])}</Money>
                </b>{" "}
                to{" "}
                <b>
                  <Money>{kes(m.acvBand[1])}</Money>
                </b>
              </>
            ) : null}
            .{" "}
            {m.cac === null ? (
              "No spend typed in for this window yet."
            ) : (
              <>
                We spend{" "}
                <b>
                  <Money>{kes(m.cac)}</Money>
                </b>
                .
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Where we bleed ──────────────────────────────────────────────────────

type Leak = {
  key: string;
  label: string;
  kes: number;
  note: string;
  to?: string;
};

function leaksOf(f: Figures, segment: Segment): Leak[] {
  const w = f.u.now[segment];
  const out: Leak[] = [];
  const ab = w.abandoned;
  if ((ab.kes ?? 0) > 0) {
    out.push({
      key: "abandoned",
      label: `${ab.checkouts ?? 0} checkouts left unpaid`,
      kes: ab.kes ?? 0,
      note: `${ab.people ? `${ab.people} people opened` : "Opened"} Paystack and never paid (at list price).`,
      to: "/console/payments",
    });
  }
  if ((w.cash.refunds ?? 0) > 0) {
    out.push({
      key: "refunds",
      label: `${w.cash.refund_count ?? 0} refunds`,
      kes: w.cash.refunds ?? 0,
      note: "Money paid back.",
      to: "/console/payments",
    });
  }
  if (segment === "learners") {
    const L = f.u.now.learners;
    const lost = L.endings.churned - L.endings.graduated;
    if (lost > 0) {
      out.push({
        key: "lost",
        label: `${lost} learners left unready`,
        kes: lost * (f.now.learners.arpa ?? 0),
        note: "A month of ARPA each: they left without passing or getting ready.",
        to: "/console/learners",
      });
    }
    if ((L.cash.offer_lost ?? 0) > 0) {
      out.push({
        key: "offer",
        label: `${L.offer_passes} passes at an offer price`,
        kes: L.cash.offer_lost ?? 0,
        note: `Below list. ${L.endings.offer_renewed_list} of ${L.endings.offer_decided} renewed at list.`,
        to: "/console/pricing",
      });
    }
  } else {
    const S = f.u.now.schools;
    if (S.lost.length > 0) {
      out.push({
        key: "lost",
        label: `${S.lost.length} schools stopped earning`,
        kes: S.lost.reduce((n, s) => n + s.mrr_start, 0),
        note: S.lost
          .slice(0, 4)
          .map((s) => s.name)
          .join(", "),
        to: "/console/schools",
      });
    }
  }
  return out.sort((a, b) => b.kes - a.kes);
}

export function Bleed({ f, segment }: { f: Figures; segment: Segment }) {
  const steps = bridge(f.u.now, segment);
  const leaks = leaksOf(f, segment);
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[14px] font-semibold">
        {SEGMENT_SAID[segment].title}
      </p>
      {(steps[0]?.value ?? 0) === 0 ? (
        <Empty>Nothing sold in this window.</Empty>
      ) : (
        <Waterfall steps={steps} format={kes} />
      )}
      {leaks.length > 0 ? (
        <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-3xl border border-line bg-surface p-0 shadow-[0_3px_0_0_var(--color-paper-lip)]">
          {leaks.map((l) => (
            <li
              key={l.key}
              className="flex items-start gap-3 px-4 py-3 sm:px-5"
            >
              <Icon
                icon={WarningIcon}
                size={16}
                className="mt-0.5 shrink-0 text-danger-strong"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-[14px] font-semibold">
                    {l.to ? (
                      <Link
                        to={l.to}
                        prefetch="intent"
                        className="underline-offset-2 hover:underline"
                      >
                        {l.label}
                      </Link>
                    ) : (
                      l.label
                    )}
                  </span>
                  <span className="text-[14px] text-danger-strong tabular-nums">
                    <Money>{kes(l.kes)}</Money>
                  </span>
                </span>
                <span className="block text-[13px] text-ink-3">{l.note}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** A chart axis's shillings: "12k", "1.2M". */
const axisKes = (n: number) =>
  Math.abs(n) >= 1_000_000
    ? `${Math.round(n / 100_000) / 10}M`
    : Math.abs(n) >= 1000
      ? `${Math.round(n / 100) / 10}k`
      : String(Math.round(n));

// ── Trends ──────────────────────────────────────────────────────────────

const LINE_OF: Record<Segment, TrendSeries> = {
  learners: { key: "learners", label: "Learners", color: "var(--color-rush)" },
  schools: {
    key: "schools",
    label: "Schools",
    color: "var(--color-plate-blue)",
    dashed: true,
  },
};

function TrendCard({
  title,
  points,
  series,
  format,
  axis,
}: {
  title: string;
  points: TrendPoint[];
  series: TrendSeries[];
  format: (n: number) => string;
  axis?: (n: number) => string;
}) {
  const money = format === kes;
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)]">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[14px] font-semibold">{title}</span>
        {series.length > 1 ? (
          <span className="flex gap-3 text-[12px] text-ink-3" aria-hidden>
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4 rounded-full"
                  style={{ background: s.color }}
                />
                {s.label}
              </span>
            ))}
          </span>
        ) : null}
      </figcaption>
      <React.Suspense
        fallback={<div className="h-44 rounded-2xl bg-paper-2/50 sm:h-48" />}
      >
        <TrendLines
          points={points}
          series={series}
          format={format}
          axis={axis}
          money={money}
        />
      </React.Suspense>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <th>{p.long}</th>
              {series.map((s) => {
                const v = p[s.key];
                return (
                  <td key={s.key}>{typeof v === "number" ? format(v) : "–"}</td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function Trends({ f, only }: { f: Figures; only?: Segment }) {
  const segs: Segment[] = only ? [only] : ["learners", "schools"];
  const series = segs.map((s) => LINE_OF[s]);
  const points = (read: (m: SegmentMetrics) => number | null): TrendPoint[] =>
    f.months.map(({ month, m }) => {
      const p: TrendPoint = {
        key: month,
        short: MONTH.format(day(month)),
        long: MONTH_LONG.format(day(month)),
      };
      for (const s of segs) p[s] = read(m[s]);
      return p;
    });
  const spend: TrendPoint[] = f.months.map(({ month, m }) => {
    const sum = (read: (x: SegmentMetrics) => number) =>
      segs.reduce((n, s) => n + read(m[s]), 0);
    return {
      key: month,
      short: MONTH.format(day(month)),
      long: MONTH_LONG.format(day(month)),
      revenue: Math.round(sum((x) => x.revenue)),
      spend: Math.round(sum((x) => x.acquisition + x.running)),
    };
  });
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
      <TrendCard
        title="MRR"
        points={points((m) => m.mrr)}
        series={series}
        format={kes}
        axis={axisKes}
      />
      <TrendCard
        title="ARPA"
        points={points((m) => m.arpa)}
        series={series}
        format={kes}
        axis={axisKes}
      />
      <TrendCard
        title="Churn a month"
        points={points((m) => (m.churn === null ? null : m.churn * 100))}
        series={series}
        format={(n) => `${n.toFixed(1)}%`}
        axis={(n) => `${Math.round(n)}%`}
      />
      <TrendCard
        title="CAC"
        points={points((m) => m.cac)}
        series={series}
        format={kes}
        axis={axisKes}
      />
      <div className="lg:col-span-2">
        <TrendCard
          title="Revenue against spend"
          points={spend}
          series={[
            {
              key: "revenue",
              label: "Net revenue",
              color: "var(--color-kenya-green)",
            },
            {
              key: "spend",
              label: "Spend (winning and running)",
              color: "var(--color-rush)",
              dashed: true,
            },
          ]}
          format={kes}
          axis={axisKes}
        />
      </div>
    </div>
  );
}

// ── Insights ────────────────────────────────────────────────────────────

const KIND: Record<
  Insight["kind"],
  { label: string; badge: "rush" | "amber" | "green" }
> = {
  bleed: { label: "Bleeding", badge: "rush" },
  watch: { label: "Watch", badge: "amber" },
  grow: { label: "Grow", badge: "green" },
};

export function Insights({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) {
    return <Empty>Nothing stands out in this window.</Empty>;
  }
  return (
    <ol className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2">
      {insights.map((i) => (
        <li
          key={i.id}
          className="flex flex-col gap-1.5 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5"
        >
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant={KIND[i.kind].badge}>{KIND[i.kind].label}</Badge>
            <span className="text-[12px] text-ink-3">
              {i.segment === "all" ? "Everyone" : SEGMENT_SAID[i.segment].title}
            </span>
          </span>
          <span className="text-[15px] leading-snug font-semibold">
            {i.title}
          </span>
          <span className="text-[14px] leading-snug text-ink-2">{i.body}</span>
        </li>
      ))}
    </ol>
  );
}

// ── What if ─────────────────────────────────────────────────────────────

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  say,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  say: (n: number) => string;
  onChange: (n: number) => void;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-baseline justify-between text-[14px]">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums">{say(value)}</span>
      </span>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        thumbLabel={label}
        valueText={say}
        onValueChange={(v) => onChange(v[0] ?? value)}
      />
    </label>
  );
}

export function WhatIfPanel({ f, segment }: { f: Figures; segment: Segment }) {
  const m = f.now[segment];
  const seed = React.useMemo(
    () => ({
      arpa: Math.round(m.arpa ?? (segment === "learners" ? 1200 : 3000)),
      churn: m.churn ?? (segment === "learners" ? 0.6 : 0.05),
      grossMargin: m.grossMargin ?? 0.8,
      cac: Math.round(m.cac ?? 0),
    }),
    [m, segment],
  );
  const [x, setX] = React.useState(seed);
  React.useEffect(() => setX(seed), [seed]);
  const r = whatIf({ ...x, capMonths: f.cap, segment });
  const tone = (metric: string, v: number | null) =>
    toneFor(v, targetFor(f.u.targets, segment, metric));
  const arpaMax = Math.max(5000, seed.arpa * 3);
  const cacMax = Math.max(2000, seed.cac * 3, seed.arpa * 4);
  const out: { label: string; value: React.ReactNode; t: Tone }[] = [
    { label: "Lifetime", value: monthsSaid(r.lifetime), t: "none" },
    { label: "LTV", value: <Money>{kes(r.ltv)}</Money>, t: "none" },
    {
      label: "LTV : CAC",
      value: times(r.ltvCac),
      t: tone("ltv_cac", r.ltvCac),
    },
    { label: "CAC ÷ ACV", value: pct(r.cacAcv), t: tone("cac_acv", r.cacAcv) },
    {
      label: "Payback",
      value: monthsSaid(r.payback),
      t: tone("payback_months", r.payback),
    },
    {
      label: "Contribution",
      value: <Money>{kes(r.contribution)}</Money>,
      t: r.contribution > 0 ? "good" : "bad",
    },
  ];
  return (
    <div className="grid gap-4 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5 lg:grid-cols-[1fr_18rem]">
      <div className="flex flex-col gap-5">
        <SliderRow
          label={
            segment === "learners"
              ? "ARPA (the price, after offers)"
              : "ARPA (price × learners × cut)"
          }
          value={x.arpa}
          min={0}
          max={arpaMax}
          step={10}
          say={kes}
          onChange={(arpa) => setX((v) => ({ ...v, arpa }))}
        />
        <SliderRow
          label="Churn a month"
          value={Math.round(x.churn * 1000) / 10}
          min={0}
          max={100}
          step={0.5}
          say={(n) => `${n.toFixed(1)}%`}
          onChange={(n) => setX((v) => ({ ...v, churn: n / 100 }))}
        />
        <SliderRow
          label="Gross margin"
          value={Math.round(x.grossMargin * 100)}
          min={0}
          max={100}
          step={1}
          say={(n) => `${n}%`}
          onChange={(n) => setX((v) => ({ ...v, grossMargin: n / 100 }))}
        />
        <SliderRow
          label="CAC"
          value={x.cac}
          min={0}
          max={cacMax}
          step={10}
          say={kes}
          onChange={(cac) => setX((v) => ({ ...v, cac }))}
        />
        <button
          type="button"
          onClick={() => setX(seed)}
          className="self-start text-[13px] font-medium text-ink-3 underline-offset-4 hover:underline"
        >
          Back to this window's figures
        </button>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-3 self-start rounded-2xl bg-paper-2 p-4">
        {out.map((o) => (
          <div key={o.label} className="flex flex-col gap-0.5">
            <dt className="text-[12px] text-ink-3">{o.label}</dt>
            <dd
              className={cn(
                "m-0 font-display text-[20px] font-semibold tabular-nums",
                TONE_TEXT[o.t === "none" ? "none" : o.t],
                o.t === "none" && "text-ink",
              )}
            >
              {o.value}
            </dd>
          </div>
        ))}
        <p className="col-span-2 m-0 text-[12px] leading-snug text-ink-3">
          Nothing is saved: slide to see what a price, churn or CAC change would
          do against the targets.
        </p>
      </dl>
    </div>
  );
}

// ── Learners: channels ──────────────────────────────────────────────────

export function ChannelTable({ rows }: { rows: ChannelMetrics[] }) {
  if (rows.every((r) => r.signups === 0 && r.spend === 0)) {
    return <Empty>No sign-ups in this window.</Empty>;
  }
  return (
    <Table aria-label="Channels">
      <TableHeader>
        <TableRow>
          <TableHead>How they came</TableHead>
          <TableHead className="text-right">Spend</TableHead>
          <TableHead className="text-right">Sign-ups</TableHead>
          <TableHead className="text-right">New payers</TableHead>
          <TableHead className="text-right">CAC</TableHead>
          <TableHead className="text-right">ARPA</TableHead>
          <TableHead className="text-right">Churn</TableHead>
          <TableHead className="text-right">LTV</TableHead>
          <TableHead className="text-right">LTV : CAC</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((c) => (
          <TableRow key={c.channel}>
            <TableCell className="font-semibold whitespace-nowrap">
              {CHANNEL_SAID[c.channel]}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              <Money>{kes(c.spend)}</Money>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {c.signups}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {c.newAccounts}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              <Money>{kes(c.cac)}</Money>
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              <Money>{kes(c.arpa)}</Money>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {pct(c.churn)}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              <Money>{kes(c.ltv)}</Money>
            </TableCell>
            <TableCell
              className={cn(
                "text-right font-semibold tabular-nums",
                c.ltvCac === null
                  ? "text-ink-3"
                  : c.ltvCac >= 6
                    ? "text-success-strong"
                    : c.ltvCac >= 3
                      ? "text-warning-strong"
                      : "text-danger-strong",
              )}
            >
              {times(c.ltvCac)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// ── Cohorts ─────────────────────────────────────────────────────────────

export function Cohorts({
  cohorts,
  segment,
}: {
  cohorts: Cohort[];
  segment: Segment;
}) {
  const rows = cohorts.filter((c) => c.size > 0);
  if (rows.length === 0) return <Empty>No one has paid yet.</Empty>;
  return (
    <CohortGrid
      caption={`${SEGMENT_SAID[segment].title}: share still paying, by the month they first paid`}
      rows={rows.map((c) => ({
        key: c.month,
        label: MONTH_LONG.format(day(c.month)),
        size: c.size,
        perAccount: kes(c.revenue / c.size),
        retained: c.retained,
      }))}
    />
  );
}

// ── Personas ────────────────────────────────────────────────────────────

export function PersonaCards({ p }: { p: Personas }) {
  const totalRevenue = p.personas.reduce((n, x) => n + x.revenue, 0);
  const people = Math.max(1, p.people);
  const shown = p.personas
    .filter((x) => x.accounts > 0)
    .sort(
      (a, b) =>
        Number(PERSONA_COPY[b.persona].customer) -
          Number(PERSONA_COPY[a.persona].customer) ||
        b.revenue - a.revenue ||
        b.accounts - a.accounts,
    );
  if (shown.length === 0)
    return <Empty>No learners signed up in this window.</Empty>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {shown.map((x) => (
        <PersonaCard
          key={x.persona}
          x={x}
          people={people}
          totalRevenue={totalRevenue}
        />
      ))}
    </div>
  );
}

function PersonaCard({
  x,
  people,
  totalRevenue,
}: {
  x: PersonaFigures;
  people: number;
  totalRevenue: number;
}) {
  const copy = PERSONA_COPY[x.persona];
  const tests = x.test_passed + x.test_failed;
  const accountShare = x.accounts / people;
  const revenueShare = totalRevenue > 0 ? x.revenue / totalRevenue : 0;
  const facts: [string, React.ReactNode][] = copy.customer
    ? [
        [
          "Paid a month (ARPA)",
          <Money key="arpa">
            {kes(x.pass_months > 0 ? x.revenue / x.pass_months : null)}
          </Money>,
        ],
        [
          "Earned each so far",
          <Money key="each">
            {kes(x.payers > 0 ? x.revenue / x.payers : null)}
          </Money>,
        ],
        ["Renewed", pct(x.payers > 0 ? x.renewers / x.payers : null)],
        [
          "Days to first pay",
          x.median_days_to_pay === null ? "–" : String(x.median_days_to_pay),
        ],
        ["Practised most", mainCourse(x)],
        ["Came by", topChannel(x)],
        [
          "Passed NTSA",
          tests > 0 ? `${x.test_passed} of ${tests}` : "no results",
        ],
      ]
    : [
        ["Practised most", mainCourse(x)],
        ["Came by", topChannel(x)],
      ];
  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-3xl border bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5",
        copy.customer ? "border-line" : "border-dashed border-line",
      )}
    >
      <header className="flex flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <h4 className="m-0 font-display text-[19px] font-semibold">
            {copy.label}
          </h4>
          <span className="text-[13px] text-ink-3 tabular-nums">
            {x.accounts}
          </span>
        </span>
        <p className="m-0 text-[13px] leading-snug text-ink-3">{copy.who}</p>
      </header>
      <div className="flex flex-col gap-1.5">
        <ShareBar
          label="Of sign-ups"
          share={accountShare}
          className="bg-ink-3"
        />
        {copy.customer ? (
          <ShareBar
            label="Of revenue"
            share={revenueShare}
            className="bg-rush"
          />
        ) : null}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
        {facts.map(([k, v]) => (
          <div key={k} className="flex min-w-0 flex-col">
            <dt className="text-ink-3">{k}</dt>
            <dd className="m-0 truncate font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 mt-auto rounded-2xl bg-paper-2 px-3 py-2 text-[13px] leading-snug">
        <b>Move:</b> {copy.move}
      </p>
    </article>
  );
}

function ShareBar({
  label,
  share,
  className,
}: {
  label: string;
  share: number;
  className: string;
}) {
  return (
    <span className="grid grid-cols-[6rem_1fr_3rem] items-center gap-2 text-[12px] text-ink-3">
      {label}
      <span className="h-2 overflow-hidden rounded-full bg-paper-2">
        <span
          className={cn("block h-full rounded-full", className)}
          style={{ width: `${Math.min(100, share * 100)}%` }}
        />
      </span>
      <span className="text-right tabular-nums">{pct(share)}</span>
    </span>
  );
}

// ── Schools ─────────────────────────────────────────────────────────────

export function SchoolTable({
  b,
  onlyTo,
}: {
  b: Breakdown;
  /** The address that shows one school only. */
  onlyTo: (schoolId: string) => string;
}) {
  const tiers = schoolTiers(b.schools);
  const rows = b.schools.filter(
    (s) => s.lifetime_kes > 0 || s.mrr_end > 0 || s.revenue > 0,
  );
  if (rows.length === 0) return <Empty>No school has earned yet.</Empty>;
  const counts = new Map<string, number>();
  for (const t of tiers.values()) counts.set(t, (counts.get(t) ?? 0) + 1);
  return (
    <div className="flex flex-col gap-4">
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-5">
        {(Object.keys(TIER_COPY) as (keyof typeof TIER_COPY)[]).map((t) => (
          <li
            key={t}
            className="flex flex-col gap-1 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)]"
          >
            <span className="flex items-baseline justify-between">
              <span className="text-[14px] font-semibold">
                {TIER_COPY[t].label}
              </span>
              <span className="font-display text-[22px] font-semibold tabular-nums">
                {counts.get(t) ?? 0}
              </span>
            </span>
            <span className="text-[12.5px] leading-snug text-ink-3">
              {TIER_COPY[t].move}
            </span>
          </li>
        ))}
      </ul>
      <Table aria-label="Schools by MRR">
        <TableHeader>
          <TableRow>
            <TableHead>School</TableHead>
            <TableHead>Tier</TableHead>
            <TableHead className="text-right">MRR</TableHead>
            <TableHead className="text-right">Change</TableHead>
            <TableHead className="text-right">ACV</TableHead>
            <TableHead className="text-right">Payers</TableHead>
            <TableHead className="text-right">By code</TableHead>
            <TableHead className="text-right">Months</TableHead>
            <TableHead className="text-right">Earned ever</TableHead>
            <TableHead className="text-right">Deal</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((s) => {
            const tier = tiers.get(s.school_id);
            const delta = s.mrr_end - s.mrr_start;
            return (
              <TableRow key={s.school_id}>
                <TableCell className="min-w-40">
                  <Link
                    to={`/console/schools/${s.school_id}/payments`}
                    prefetch="intent"
                    className="block font-semibold underline-offset-2 hover:underline"
                  >
                    {s.name}
                  </Link>
                  <Link
                    to={onlyTo(s.school_id)}
                    preventScrollReset
                    className="text-[12px] text-ink-3 underline-offset-2 hover:underline"
                  >
                    Only this school
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap text-ink-2">
                  {tier ? TIER_COPY[tier].label : "–"}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  <Money>{kes(s.mrr_end)}</Money>
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right whitespace-nowrap tabular-nums",
                    delta > 0
                      ? "text-success-strong"
                      : delta < 0
                        ? "text-danger-strong"
                        : "text-ink-3",
                  )}
                >
                  {delta === 0 ? (
                    "–"
                  ) : (
                    <Money>{`${delta > 0 ? "+" : "−"}${kes(Math.abs(delta))}`}</Money>
                  )}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  <Money>{kes(s.mrr_end * 12)}</Money>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.payers}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.passes > 0 ? pct(s.code_joined / s.passes) : "–"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.months_earning}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  <Money>{kes(s.lifetime_kes)}</Money>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {s.deal_percent}%
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

// ── Spend ───────────────────────────────────────────────────────────────

const SEGMENT_WORD: Record<string, string> = {
  learners: "Learners",
  schools: "Schools",
  shared: "Shared",
};

export function SpendTable({
  entries,
  linkTo,
}: {
  entries: CostEntry[];
  linkTo: (path: string) => string;
}) {
  if (entries.length === 0) {
    return (
      <Empty>
        No spend in this window. Add what you spent on ads, school visits,
        hosting and the rest (any cadence: a day, a week, a month).
      </Empty>
    );
  }
  const total = entries.reduce((n, e) => n + e.in_window_kes, 0);
  return (
    <Table aria-label="Spend in this window">
      <TableHeader>
        <TableRow>
          <TableHead>Days</TableHead>
          <TableHead>Category</TableHead>
          <TableHead>For</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">In this window</TableHead>
          <TableHead>Added by</TableHead>
          <TableHead className="w-20">
            <span className="sr-only">Change</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((e) => (
          <TableRow key={e.id}>
            <TableCell className="whitespace-nowrap">
              {e.starts_on === e.ends_on
                ? sayDay(e.starts_on)
                : sayRange(e.starts_on, e.ends_on)}
            </TableCell>
            <TableCell className="min-w-36">
              <span className="block font-semibold">{e.category}</span>
              {e.utm_campaign || e.note ? (
                <span className="block text-[12.5px] text-ink-3">
                  {[e.utm_campaign && `Campaign ${e.utm_campaign}`, e.note]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : null}
            </TableCell>
            <TableCell className="whitespace-nowrap text-ink-2">
              {SEGMENT_WORD[e.segment] ?? e.segment} ·{" "}
              {e.kind === "acquisition" ? "winning" : "running"}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              <Money>{kes(e.amount_kes)}</Money>
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              <Money>{kes(e.in_window_kes)}</Money>
            </TableCell>
            <TableCell className="whitespace-nowrap text-ink-3">
              {e.updated_by_name}
            </TableCell>
            <TableCell>
              <span className="flex justify-end gap-1">
                <Link
                  to={linkTo(`/console/economics/spend/${e.id}`)}
                  preventScrollReset
                  aria-label={`Change ${e.category} spend`}
                  className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-paper-2 hover:text-ink"
                >
                  <Icon icon={EditIcon} size={15} />
                </Link>
                <Link
                  to={linkTo(`/console/economics/spend/${e.id}/delete`)}
                  preventScrollReset
                  aria-label={`Remove ${e.category} spend`}
                  className="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-paper-2 hover:text-danger-strong"
                >
                  <Icon icon={DeleteIcon} size={15} />
                </Link>
              </span>
            </TableCell>
          </TableRow>
        ))}
        <TableRow>
          <TableCell colSpan={4} className="font-semibold">
            Counted in this window
          </TableCell>
          <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
            <Money>{kes(total)}</Money>
          </TableCell>
          <TableCell colSpan={2} />
        </TableRow>
      </TableBody>
    </Table>
  );
}

export function CategoryCount({ categories }: { categories: CostCategory[] }) {
  const live = categories.filter((c) => !c.archived_at).length;
  return (
    <span className="text-[13px] text-ink-3">
      {live} categor{live === 1 ? "y" : "ies"} in use
    </span>
  );
}

// ── How we count ────────────────────────────────────────────────────────

export function HowWeCount({ split }: { split: EconWindow["split"] }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 rounded-3xl border border-line bg-surface px-4 py-3 text-left text-[15px] font-semibold shadow-[0_3px_0_0_var(--color-paper-lip)] sm:px-5">
        Every figure, what it means and how it is counted
        <Icon
          icon={ChevronDownIcon}
          size={18}
          className={cn("transition-transform", open && "rotate-180")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-3">
        <dl className="m-0 grid gap-3 lg:grid-cols-2">
          {Object.values(METRICS).map((m) => (
            <div
              key={m.id}
              className="flex flex-col gap-1 rounded-2xl bg-paper-2/60 px-4 py-3 text-[13.5px] leading-snug"
            >
              <dt className="text-[15px] font-semibold">{m.label}</dt>
              <dd className="m-0">{m.short}</dd>
              <dd className="m-0 font-mono text-[12.5px] text-ink-2">
                {m.formula}
              </dd>
              <dd className="m-0 text-ink-3">{m.how}</dd>
            </div>
          ))}
          <div className="flex flex-col gap-1 rounded-2xl bg-paper-2/60 px-4 py-3 text-[13.5px] leading-snug lg:col-span-2">
            <dt className="text-[15px] font-semibold">Shared spend</dt>
            <dd className="m-0">
              Spend for both kinds of customer is split between them{" "}
              {split.by === "none"
                ? "not at all: it is left out of each category's CAC and margin, and shown on its own."
                : split.by === "accounts"
                  ? `by their share of new accounts (learners took ${pct(split.acquisition_learners)} of shared winning spend) and running costs by their share of revenue (learners ${pct(split.running_learners)}).`
                  : `by their share of revenue (learners took ${pct(split.acquisition_learners)} of shared winning spend and ${pct(split.running_learners)} of running costs).`}{" "}
              Change it with the Shared spend filter.
            </dd>
          </div>
        </dl>
      </CollapsibleContent>
    </Collapsible>
  );
}
