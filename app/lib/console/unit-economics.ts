/**
 * Unit economics in one place (owner, 2026-12-10: "we want to obsess over
 * our unit economics so we can properly grow"). The database returns raw
 * shillings and counts per customer category
 * (`app/database/console/unit-economics.ts`); this file turns them into the
 * ratios (MRR, ARR, ARPA, churn, LTV, CAC, ACV, payback ...), says what each
 * means and how it was worked out with this window's own numbers, grades
 * them against the su's targets, and reads them into ranked insights. Pure,
 * so tests walk every formula.
 *
 * Two customer categories, never only blended:
 *   learners  a learner on DriveRush's own pass; they stay about a month
 *             (learning to drive is a month), so churn is high by nature,
 *             and churn after passing the test (graduated) is the product
 *             working, not a leak
 *   schools   a driving school; its revenue is DriveRush's share of every
 *             pass its learners pay, month after month
 */
import type {
  Breakdown,
  EconWindow,
  LearnerChannel,
  PersonaFigures,
  PersonaId,
  Segment,
  Target,
} from "~/database/console/unit-economics";

/** Days in an average month: windows of any length are read per month. */
export const MONTH_DAYS = 30.4375;
/** Fewer pass endings than this and churn is a guess. */
export const TOO_EARLY_ENDINGS = 20;
export const DEFAULT_CAP_MONTHS = 24;

// ── Formatting ───────────────────────────────────────────────────────────

const WHOLE = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const ONE = new Intl.NumberFormat("en-KE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** "KES 1,380"; a dash for nothing. */
export function kes(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "–";
  return `KES ${WHOLE.format(Math.round(n))}`;
}

/** "KES 12.4k", "KES 1.2M" for tight places (charts, tiles). */
export function kesShort(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "–";
  const a = Math.abs(n);
  if (a >= 1_000_000) return `KES ${ONE.format(n / 1_000_000)}M`;
  if (a >= 10_000) return `KES ${WHOLE.format(n / 1000)}k`;
  return kes(n);
}

/** "42%" (a share given as 0 to 1); a dash for nothing. */
export function pct(n: number | null, digits = 0): string {
  if (n === null || !Number.isFinite(n)) return "–";
  return `${(n * 100).toFixed(digits)}%`;
}

/** "2.7×"; a dash for nothing. */
export function times(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "–";
  return `${n >= 10 ? WHOLE.format(n) : ONE.format(n)}×`;
}

/** "1.4 months", "under a week". */
export function months(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "–";
  if (n < 0.25) return "under a week";
  return `${ONE.format(n)} month${n === 1 ? "" : "s"}`;
}

const div = (a: number, b: number): number | null =>
  b > 0 && Number.isFinite(a) ? a / b : null;

// ── The figures per customer category ───────────────────────────────────

export type SegmentMetrics = {
  segment: Segment;
  /** MRR at the window's end: each running pass's money over its months. */
  mrr: number;
  arr: number;
  accounts: number;
  arpa: number | null;
  netNewMrr: number;
  quickRatio: number | null;
  /** DriveRush's money earned in the window (each pass spread by day). */
  revenue: number;
  fees: number;
  running: number;
  grossMargin: number | null;
  /** Monthly churn (0 to 1); null with nothing to count. */
  churn: number | null;
  /** Learners: churn that was not after passing or getting ready. */
  lostChurn: number | null;
  /** Learners: the share of leavers who had passed or were ready. */
  graduatedShare: number | null;
  /** Schools: MRR kept from the schools paying at the start. */
  nrr: number | null;
  renewalRate: number | null;
  /** Months an account pays, 1 / churn, capped. */
  lifetime: number | null;
  tooEarly: boolean;
  capped: boolean;
  ltv: number | null;
  acquisition: number;
  newAccounts: number;
  cac: number | null;
  paidCac: number | null;
  costPerSignup: number | null;
  acv: number | null;
  cacAcv: number | null;
  ltvCac: number | null;
  payback: number | null;
  contribution: number | null;
  /** The most the targets let us pay to win one account. */
  maxCac: number | null;
  /** The ACV rule's band (low and high share of ACV) in shillings. */
  acvBand: [number, number] | null;
};

export type Inputs = {
  w: EconWindow;
  capMonths: number;
  targets: Target[];
};

export function targetFor(
  targets: Target[],
  segment: Segment,
  metric: string,
): Target | null {
  return (
    targets.find((t) => t.segment === segment && t.metric === metric) ?? null
  );
}

/** A window's churn share as a monthly rate (compounded). */
export function monthlyRate(share: number, days: number): number | null {
  if (!(days > 0) || share < 0) return null;
  if (share >= 1) return 1;
  return 1 - Math.pow(1 - share, MONTH_DAYS / days);
}

function lifetimeOf(churn: number | null, cap: number) {
  if (churn === null) return { lifetime: null, capped: false };
  if (churn <= 0) return { lifetime: cap, capped: true };
  const l = 1 / churn;
  return l > cap
    ? { lifetime: cap, capped: true }
    : { lifetime: l, capped: false };
}

export function learnerMetrics({
  w,
  capMonths,
  targets,
}: Inputs): SegmentMetrics {
  const s = w.learners;
  const mv = s.movements;
  const e = s.endings;
  const running = s.run_own + s.run_shared;
  const grossMargin = div(s.revenue - s.fees - running, s.revenue);
  const churn = div(e.churned, e.decided_months);
  const { lifetime, capped } = lifetimeOf(churn, capMonths);
  const arpa = div(s.mrr_end, s.accounts_end);
  const acquisition = s.acq_own + s.acq_shared;
  // Nothing typed in is no CAC, not a free account.
  const cac =
    s.new_accounts > 0 && acquisition > 0 ? acquisition / s.new_accounts : null;
  const ltv =
    arpa !== null && grossMargin !== null && lifetime !== null
      ? arpa * grossMargin * lifetime
      : null;
  const acv =
    arpa !== null && lifetime !== null ? arpa * Math.min(12, lifetime) : null;
  return finish("learners", {
    mrr: s.mrr_end,
    accounts: s.accounts_end,
    arpa,
    mv,
    revenue: s.revenue,
    fees: s.fees,
    running,
    grossMargin,
    churn,
    lostChurn: div(e.churned - e.graduated, e.decided_months),
    graduatedShare: div(e.graduated, e.churned),
    nrr: null,
    renewalRate: div(e.renewed, e.decided),
    lifetime,
    capped,
    tooEarly: e.decided < TOO_EARLY_ENDINGS,
    ltv,
    acquisition,
    newAccounts: s.new_accounts,
    cac,
    paidCac:
      s.paid_new_accounts > 0 ? s.paid_spend / s.paid_new_accounts : null,
    costPerSignup: s.signups > 0 ? acquisition / s.signups : null,
    acv,
    targets,
  });
}

export function schoolMetrics({
  w,
  capMonths,
  targets,
}: Inputs): SegmentMetrics {
  const s = w.schools;
  const mv = s.movements;
  const days = Math.max(w.elapsed_days, 1);
  const running = s.run_own + s.run_shared;
  // Schools pay Paystack's fee out of their own share: DriveRush pays none.
  const grossMargin = div(s.revenue - running, s.revenue);
  const lostShare = div(s.lost_accounts, s.accounts_start);
  const churn = lostShare === null ? null : monthlyRate(lostShare, days);
  const { lifetime, capped } = lifetimeOf(churn, capMonths);
  const arpa = div(s.mrr_end, s.accounts_end);
  const acquisition = s.acq_own + s.acq_shared;
  // Nothing typed in is no CAC, not a free account.
  const cac =
    s.new_accounts > 0 && acquisition > 0 ? acquisition / s.new_accounts : null;
  const ltv =
    arpa !== null && grossMargin !== null && lifetime !== null
      ? arpa * grossMargin * lifetime
      : null;
  return finish("schools", {
    mrr: s.mrr_end,
    accounts: s.accounts_end,
    arpa,
    mv,
    revenue: s.revenue,
    fees: 0,
    running,
    grossMargin,
    churn,
    lostChurn: churn,
    graduatedShare: null,
    nrr: div(s.retained_mrr, s.mrr_start),
    renewalRate: lostShare === null ? null : 1 - lostShare,
    lifetime,
    capped,
    tooEarly: s.accounts_start < 5,
    ltv,
    acquisition,
    newAccounts: s.new_accounts,
    cac,
    paidCac: null,
    costPerSignup: null,
    acv: arpa === null ? null : arpa * 12,
    targets,
  });
}

function finish(
  segment: Segment,
  m: {
    mrr: number;
    accounts: number;
    arpa: number | null;
    mv: EconWindow["learners"]["movements"];
    revenue: number;
    fees: number;
    running: number;
    grossMargin: number | null;
    churn: number | null;
    lostChurn: number | null;
    graduatedShare: number | null;
    nrr: number | null;
    renewalRate: number | null;
    lifetime: number | null;
    capped: boolean;
    tooEarly: boolean;
    ltv: number | null;
    acquisition: number;
    newAccounts: number;
    cac: number | null;
    paidCac: number | null;
    costPerSignup: number | null;
    acv: number | null;
    targets: Target[];
  },
): SegmentMetrics {
  const up = m.mv.new + m.mv.expansion + m.mv.reactivated;
  const down = m.mv.churned + m.mv.contraction;
  const monthlyMargin =
    m.arpa !== null && m.grossMargin !== null ? m.arpa * m.grossMargin : null;
  const ltvTarget = targetFor(m.targets, segment, "ltv_cac");
  const acvTarget = targetFor(m.targets, segment, "cac_acv");
  return {
    segment,
    mrr: m.mrr,
    arr: m.mrr * 12,
    accounts: m.accounts,
    arpa: m.arpa,
    netNewMrr: up - down,
    quickRatio: down > 0 ? up / down : null,
    revenue: m.revenue,
    fees: m.fees,
    running: m.running,
    grossMargin: m.grossMargin,
    churn: m.churn,
    lostChurn: m.lostChurn,
    graduatedShare: m.graduatedShare,
    nrr: m.nrr,
    renewalRate: m.renewalRate,
    lifetime: m.lifetime,
    tooEarly: m.tooEarly,
    capped: m.capped,
    ltv: m.ltv,
    acquisition: m.acquisition,
    newAccounts: m.newAccounts,
    cac: m.cac,
    paidCac: m.paidCac,
    costPerSignup: m.costPerSignup,
    acv: m.acv,
    cacAcv: m.cac !== null && m.acv ? m.cac / m.acv : null,
    ltvCac: m.ltv !== null && m.cac ? m.ltv / m.cac : null,
    payback:
      m.cac !== null && monthlyMargin !== null && monthlyMargin > 0
        ? m.cac / monthlyMargin
        : null,
    contribution: m.ltv !== null && m.cac !== null ? m.ltv - m.cac : null,
    maxCac:
      m.ltv !== null && ltvTarget && ltvTarget.target > 0
        ? m.ltv / ltvTarget.target
        : null,
    acvBand:
      m.acv !== null && acvTarget
        ? [
            m.acv * (acvTarget.low ?? acvTarget.target),
            m.acv * acvTarget.target,
          ]
        : null,
  };
}

// ── Targets ─────────────────────────────────────────────────────────────

export type Tone = "good" | "warn" | "bad" | "none";

/** good at or past the target, bad past the floor, warn between. */
export function toneFor(value: number | null, t: Target | null): Tone {
  if (value === null || !Number.isFinite(value) || !t) return "none";
  if (t.direction === "higher") {
    if (value >= t.target) return "good";
    return value >= t.floor ? "warn" : "bad";
  }
  if (value <= t.target) return "good";
  return value <= t.floor ? "warn" : "bad";
}

/** The value a target metric reads from a category's figures. */
export function valueFor(m: SegmentMetrics, metric: string): number | null {
  switch (metric) {
    case "ltv_cac":
      return m.ltvCac;
    case "cac_acv":
      return m.cacAcv;
    case "payback_months":
      return m.payback;
    case "gross_margin":
      return m.grossMargin;
    case "quick_ratio":
      return m.quickRatio;
    case "lost_churn":
      return m.lostChurn;
    case "nrr":
      return m.nrr;
    default:
      return null;
  }
}

export const TARGET_LABELS: Record<
  string,
  { label: string; say: (n: number) => string; rule: string }
> = {
  ltv_cac: {
    label: "LTV : CAC",
    say: times,
    rule: "What an account brings in over its life for every shilling spent winning it. The owner's rule: CAC at most 1/6 of LTV (6×).",
  },
  cac_acv: {
    label: "CAC ÷ ACV",
    say: (n) => pct(n),
    rule: "The ACV rule: spend about 50% to 75% of an account's first-year value to win it. Under the band there is room to spend more; over it, cut.",
  },
  payback_months: {
    label: "Payback",
    say: months,
    rule: "Months of gross profit to earn back what winning the account cost. A learner stays about a month, so theirs must pay back within one.",
  },
  gross_margin: {
    label: "Gross margin",
    say: (n) => pct(n),
    rule: "What is left of DriveRush's revenue after Paystack's fees and running costs.",
  },
  quick_ratio: {
    label: "Quick ratio",
    say: times,
    rule: "MRR gained (new, back, grown) for every shilling of MRR lost. Under 1 shrinks; 4 or more grows efficiently.",
  },
  lost_churn: {
    label: "Lost churn",
    say: (n) => pct(n),
    rule: "Learners who leave a month without having passed or got ready. Graduates leaving is the product working; these are the bleed.",
  },
  nrr: {
    label: "Net revenue retention",
    say: (n) => pct(n),
    rule: "This window's MRR from the schools paying at its start, against their MRR then. Over 100% the schools grow on their own.",
  },
};

/** Targets kept as a share (0 to 1), typed and shown as percentages. */
export const SHARE_METRICS: ReadonlySet<string> = new Set([
  "cac_acv",
  "gross_margin",
  "lost_churn",
  "nrr",
]);

export type ScoreRow = {
  target: Target;
  value: number | null;
  tone: Tone;
  /** Under the ACV band's low edge: room to spend more. */
  under: boolean;
};

export function scorecard(m: SegmentMetrics, targets: Target[]): ScoreRow[] {
  return targets
    .filter((t) => t.segment === m.segment)
    .map((t) => {
      const value = valueFor(m, t.metric);
      return {
        target: t,
        value,
        tone: toneFor(value, t),
        under: t.low !== null && value !== null && value < t.low,
      };
    });
}

// ── The metric catalogue: what each figure means and how it is counted ──

export type MetricId =
  | "mrr"
  | "arr"
  | "arpa"
  | "acv"
  | "churn"
  | "lost_churn"
  | "nrr"
  | "lifetime"
  | "ltv"
  | "cac"
  | "paid_cac"
  | "ltv_cac"
  | "cac_acv"
  | "payback"
  | "gross_margin"
  | "contribution"
  | "quick_ratio"
  | "net_new_mrr";

export type MetricInfo = {
  id: MetricId;
  label: string;
  /** One line: what it is. */
  short: string;
  /** The formula in words. */
  formula: string;
  /** How DriveRush counts it, from which rows. */
  how: string;
  /** What good looks like. */
  good: string;
};

export const METRICS: Record<MetricId, MetricInfo> = {
  mrr: {
    id: "mrr",
    label: "MRR",
    short:
      "Monthly recurring revenue: DriveRush's money from passes running right now, per month.",
    formula:
      "Sum over running passes of (DriveRush's share ÷ the pass's months)",
    how: "A snapshot at the window's end (today for a window that runs to today). A month's pass counts whole; a 3-month pass a third. A school pass counts only DriveRush's cut and the self-enrolment fee. Refunds, free time and invite days count nothing.",
    good: "Rising month on month, with more of it from renewals than from new accounts.",
  },
  arr: {
    id: "arr",
    label: "ARR",
    short: "Annual run rate: MRR × 12. What a year would bring if today held.",
    formula: "MRR × 12",
    how: "A run rate, not money booked: learners come and go monthly, so read it as momentum.",
    good: "Growing faster than spend.",
  },
  arpa: {
    id: "arpa",
    label: "ARPA",
    short: "Average revenue per account, per month.",
    formula: "MRR ÷ paying accounts",
    how: "Accounts are learners on an own pass for direct learners, and schools with a pass earning for schools. Offer prices (the KES 10 month) pull it down: filter Pricing to list to see the real price.",
    good: "Close to list price for learners; rising for schools as each brings more learners.",
  },
  acv: {
    id: "acv",
    label: "ACV",
    short: "Annual contract value: what one account brings in its first year.",
    formula:
      "Learners: ARPA × expected paying months in a year (lifetime, at most 12). Schools: ARPA × 12",
    how: "Learners rarely pay 12 months, so their ACV is ARPA times how long they stay. A school earns every month, so its ACV is the year's run rate.",
    good: "High enough that winning an account at 50% to 75% of it is affordable (the ACV rule).",
  },
  churn: {
    id: "churn",
    label: "Churn",
    short: "The share of paying accounts that stop each month.",
    formula:
      "Learners: passes not renewed within the grace ÷ pass months that ended. Schools: schools that stopped earning ÷ schools earning at the start, per month",
    how: "A learner's pass that ended counts once its grace (filter) is over; a 3-month pass counts as 3 months at risk. A school is lost when it earned at the window's start and nothing at its end.",
    good: "Learners: high churn is normal (a month to learn). Watch lost churn. Schools: under 3% a month.",
  },
  lost_churn: {
    id: "lost_churn",
    label: "Lost churn",
    short: "Learners who left without passing the test or getting ready.",
    formula:
      "(Learners who left − those who had passed or were ready) ÷ pass months that ended",
    how: "Graduated means their NTSA test result says passed, or the board marked them ready, by the end of the grace.",
    good: "Under the target: most leavers should be graduates.",
  },
  nrr: {
    id: "nrr",
    label: "NRR",
    short:
      "Net revenue retention: how the schools already paying grow or shrink on their own.",
    formula:
      "MRR now from schools paying at the window's start ÷ their MRR then",
    how: "New schools are left out. Over 100% means the schools grow (more learners) faster than any are lost.",
    good: "100% or more.",
  },
  lifetime: {
    id: "lifetime",
    label: "Lifetime",
    short: "How many months an account pays, on average.",
    formula: "1 ÷ monthly churn, capped (filter)",
    how: "With no churn yet it is the cap, and the page says so. Fewer than 20 endings and it is a guess.",
    good: "Learners: a month or more. Schools: years.",
  },
  ltv: {
    id: "ltv",
    label: "LTV",
    short: "Lifetime value: the gross profit one account brings over its life.",
    formula: "ARPA × gross margin × lifetime",
    how: "Profit, not revenue: Paystack's fees and running costs come off first. Beside it, cohorts show what accounts have really brought so far.",
    good: "At least 6 × CAC (the owner's rule).",
  },
  cac: {
    id: "cac",
    label: "CAC",
    short:
      "Customer acquisition cost: what it costs to win one paying account.",
    formula:
      "Acquisition spend in the window ÷ new paying accounts in the window",
    how: "Spend is what the su typed in, counted day by day across its range. Shared spend is split between learners and schools by the Split filter. A new account paid for the first time in the window.",
    good: "At most LTV ÷ 6, and 50% to 75% of ACV.",
  },
  paid_cac: {
    id: "paid_cac",
    label: "Paid CAC",
    short:
      "CAC on paid ads only: Meta and TikTok spend ÷ the payers they first brought.",
    formula:
      "Meta + TikTok spend ÷ new payers whose first visit was a Meta or TikTok ad",
    how: "First touch: the ad or tagged link a learner first arrived from (learner_acquisition). Payers from other channels are not in it.",
    good: "Lower than blended CAC means ads work; higher means word of mouth carries you.",
  },
  ltv_cac: {
    id: "ltv_cac",
    label: "LTV : CAC",
    short:
      "Gross profit an account brings for every shilling spent winning it.",
    formula: "LTV ÷ CAC",
    how: "Both from the same window and filters.",
    good: "6× or more (the owner's target); under 3× bleeds; under 1× loses money on every account.",
  },
  cac_acv: {
    id: "cac_acv",
    label: "CAC ÷ ACV",
    short: "The ACV rule: CAC as a share of an account's first-year value.",
    formula: "CAC ÷ ACV",
    how: "Under 50% there is room to spend more on growth; over 75% winning accounts costs too much.",
    good: "50% to 75%.",
  },
  payback: {
    id: "payback",
    label: "Payback",
    short:
      "Months until an account's gross profit repays what winning it cost.",
    formula: "CAC ÷ (ARPA × gross margin)",
    how: "If payback is longer than the lifetime, the account never pays for itself.",
    good: "Learners within 1 month; schools within 6.",
  },
  gross_margin: {
    id: "gross_margin",
    label: "Gross margin",
    short:
      "What is left of DriveRush's revenue after Paystack and running costs.",
    formula:
      "(Revenue − Paystack fees DriveRush paid − running costs) ÷ revenue",
    how: "Revenue is DriveRush's share, earned day by day. Schools pay Paystack's fee on their own passes, so theirs carries none. Shared running costs are split by revenue.",
    good: "70% or more.",
  },
  contribution: {
    id: "contribution",
    label: "Contribution",
    short: "What one account leaves DriveRush after paying to win it.",
    formula: "LTV − CAC",
    how: "Negative means every new account loses money.",
    good: "Positive and growing.",
  },
  quick_ratio: {
    id: "quick_ratio",
    label: "Quick ratio",
    short: "Growth efficiency: MRR gained for every shilling of MRR lost.",
    formula:
      "(New + reactivated + expansion MRR) ÷ (churned + contraction MRR)",
    how: "From the MRR at the window's start and end, account by account.",
    good: "4 or more; under 1 the business shrinks.",
  },
  net_new_mrr: {
    id: "net_new_mrr",
    label: "Net new MRR",
    short: "How much MRR moved in the window, all movements together.",
    formula: "New + reactivated + expansion − contraction − churned",
    how: "Account by account between the window's start and end.",
    good: "Positive every month.",
  },
};

/** The formula with this window's numbers, for the info card. */
export function plugIn(id: MetricId, m: SegmentMetrics): string {
  const who = m.segment === "learners" ? "learners" : "schools";
  switch (id) {
    case "mrr":
      return `${kes(m.mrr)} from ${m.accounts} paying ${who}`;
    case "arr":
      return `${kes(m.mrr)} × 12 = ${kes(m.arr)}`;
    case "arpa":
      return `${kes(m.mrr)} ÷ ${m.accounts} ${who} = ${kes(m.arpa)}`;
    case "acv":
      return m.segment === "learners"
        ? `${kes(m.arpa)} × ${m.lifetime === null ? "–" : ONE.format(Math.min(12, m.lifetime))} months = ${kes(m.acv)}`
        : `${kes(m.arpa)} × 12 = ${kes(m.acv)}`;
    case "churn":
      return `${pct(m.churn, 1)} a month${m.tooEarly ? " (too few endings yet: a guess)" : ""}`;
    case "lost_churn":
      return `${pct(m.lostChurn, 1)} a month; ${pct(m.graduatedShare)} of leavers had passed or were ready`;
    case "nrr":
      return `${pct(m.nrr)} of the starting schools' MRR kept`;
    case "lifetime":
      return m.churn === null
        ? "No pass has ended yet"
        : `1 ÷ ${pct(m.churn, 1)} = ${months(m.lifetime)}${m.capped ? " (the cap)" : ""}`;
    case "ltv":
      return `${kes(m.arpa)} × ${pct(m.grossMargin)} × ${months(m.lifetime)} = ${kes(m.ltv)}`;
    case "cac":
      return `${kes(m.acquisition)} ÷ ${m.newAccounts} new = ${kes(m.cac)}`;
    case "paid_cac":
      return `${kes(m.paidCac)} per payer from a paid ad`;
    case "ltv_cac":
      return `${kes(m.ltv)} ÷ ${kes(m.cac)} = ${times(m.ltvCac)}`;
    case "cac_acv":
      return `${kes(m.cac)} ÷ ${kes(m.acv)} = ${pct(m.cacAcv)}`;
    case "payback":
      return `${kes(m.cac)} ÷ (${kes(m.arpa)} × ${pct(m.grossMargin)}) = ${months(m.payback)}`;
    case "gross_margin":
      return `(${kes(m.revenue)} − ${kes(m.fees)} − ${kes(m.running)}) ÷ ${kes(m.revenue)} = ${pct(m.grossMargin)}`;
    case "contribution":
      return `${kes(m.ltv)} − ${kes(m.cac)} = ${kes(m.contribution)}`;
    case "quick_ratio":
      return `${times(m.quickRatio)}`;
    case "net_new_mrr":
      return `${kes(m.netNewMrr)}`;
  }
}

// ── What if ─────────────────────────────────────────────────────────────

export type WhatIf = {
  arpa: number;
  churn: number;
  grossMargin: number;
  cac: number;
  capMonths: number;
  /** Learners: ACV is ARPA × lifetime (at most 12); schools: ARPA × 12. */
  segment: Segment;
};

export function whatIf(x: WhatIf) {
  const { lifetime } = lifetimeOf(x.churn, x.capMonths);
  const life = lifetime ?? x.capMonths;
  const ltv = x.arpa * x.grossMargin * life;
  const acv =
    x.segment === "learners" ? x.arpa * Math.min(12, life) : x.arpa * 12;
  const monthly = x.arpa * x.grossMargin;
  return {
    lifetime: life,
    ltv,
    acv,
    ltvCac: x.cac > 0 ? ltv / x.cac : null,
    cacAcv: acv > 0 ? x.cac / acv : null,
    payback: monthly > 0 ? x.cac / monthly : null,
    contribution: ltv - x.cac,
  };
}

// ── Where the money goes: the bridge from list price to what is kept ────

export type BridgeStep = {
  key: string;
  label: string;
  /** Positive for a total, negative for money going out. */
  value: number;
  total?: boolean;
  meaning: string;
};

export function bridge(w: EconWindow, segment: Segment): BridgeStep[] {
  const s = w[segment];
  const c = s.cash;
  const atList = c.at_list ?? 0;
  const offer = c.offer_lost ?? 0;
  const share = c.school_share ?? 0;
  const refunds = c.refunds ?? 0;
  const fees = c.fees ?? 0;
  const acquisition = s.acq_own + s.acq_shared;
  const running = s.run_own + s.run_shared;
  const kept = atList - offer - share - refunds - fees - acquisition - running;
  const steps: BridgeStep[] = [
    {
      key: "list",
      label: "At list price",
      value: atList,
      total: true,
      meaning: "what the passes sold in the window would bring at full price",
    },
    {
      key: "offer",
      label: "Offer price",
      value: -offer,
      meaning: "left on the table by offers like the KES 10 month",
    },
    {
      key: "share",
      label: "Schools' share",
      value: -share,
      meaning: "the school's part of each school pass, paid to the school",
    },
    {
      key: "refunds",
      label: "Refunds",
      value: -refunds,
      meaning: "passes paid then refunded",
    },
    {
      key: "fees",
      label: "Paystack fees",
      value: -fees,
      meaning: "fees DriveRush paid on its own passes",
    },
    {
      key: "acquisition",
      label: "Acquisition",
      value: -acquisition,
      meaning: "spend to win accounts, as typed in",
    },
    {
      key: "running",
      label: "Running costs",
      value: -running,
      meaning: "hosting, database, email and the rest",
    },
    {
      key: "kept",
      label: "DriveRush keeps",
      value: kept,
      total: true,
      meaning: "cash left after everything above",
    },
  ];
  return segment === "learners"
    ? steps.filter((s) => s.key !== "share")
    : steps.filter((s) => s.key !== "offer" && s.key !== "fees");
}

// ── Channels ────────────────────────────────────────────────────────────

export type ChannelMetrics = {
  channel: LearnerChannel;
  spend: number;
  signups: number;
  newAccounts: number;
  cac: number | null;
  costPerSignup: number | null;
  arpa: number | null;
  churn: number | null;
  ltv: number | null;
  ltvCac: number | null;
};

export function channelMetrics(
  b: Breakdown,
  learners: SegmentMetrics,
  capMonths: number,
): ChannelMetrics[] {
  return b.channels.map((c) => {
    const arpa =
      c.accounts_end > 0 ? c.mrr_end / c.accounts_end : learners.arpa;
    const churn =
      c.decided_months > 0 ? c.churned / c.decided_months : learners.churn;
    const { lifetime } = lifetimeOf(churn, capMonths);
    const ltv =
      arpa !== null && learners.grossMargin !== null && lifetime !== null
        ? arpa * learners.grossMargin * lifetime
        : null;
    const cac =
      c.new_accounts > 0 && c.spend > 0 ? c.spend / c.new_accounts : null;
    return {
      channel: c.channel,
      spend: c.spend,
      signups: c.signups,
      newAccounts: c.new_accounts,
      cac,
      costPerSignup: c.signups > 0 ? c.spend / c.signups : null,
      arpa,
      churn,
      ltv,
      ltvCac: ltv !== null && cac ? ltv / cac : null,
    };
  });
}

export const CHANNEL_SAID: Record<LearnerChannel, string> = {
  ads_meta: "Meta ads",
  ads_tiktok: "TikTok ads",
  campaign: "Tagged links",
  friend: "A friend's invite",
  direct: "Direct",
};

// ── Personas ────────────────────────────────────────────────────────────

export const PERSONA_COPY: Record<
  PersonaId,
  { label: string; who: string; move: string; customer: boolean }
> = {
  crammer: {
    label: "Test-day crammer",
    who: "Paid with the test close (within 30 days), or did most of their practice in one two-week push.",
    move: "Sell the month when the test is booked: a countdown, a mock-a-day plan, and the 3-month pass to those testing later.",
    customer: true,
  },
  graduate: {
    label: "Graduate",
    who: "Passed the NTSA test or got ready, then let the pass end. The product worked.",
    move: "Turn them into referrers: an invite card after the pass, a proud share, and a school review ask.",
    customer: true,
  },
  bargain: {
    label: "Bargain hunter",
    who: "Only ever paid an offer price, never the list price.",
    move: "Show the full month's value before the offer ends; renew at list with a small loyalty nudge, not another offer.",
    customer: true,
  },
  steady: {
    label: "Steady self-starter",
    who: "Practises 8 or more days a month and renews.",
    move: "Your best accounts: find more like them (their channel), and offer the 3-month pass.",
    customer: true,
  },
  lapsed: {
    label: "Lapsed payer",
    who: "Paid, the pass ended, quiet for 30 days and not ready.",
    move: "Win back with progress: the levels left, their test date, a renewal reminder before the pass ends.",
    customer: true,
  },
  other: {
    label: "Everyone else paying",
    who: "Paying learners no rule above fits yet (often new this month).",
    move: "Watch where they move next month.",
    customer: true,
  },
  shopper: {
    label: "Window shopper",
    who: "Signed up and met a wall or an offer (or opened a checkout) but never paid.",
    move: "Your biggest pool: test which wall converts, chase abandoned checkouts, and show the price earlier.",
    customer: false,
  },
  browser: {
    label: "Browser",
    who: "Signed up and never reached a wall or an offer.",
    move: "Get them to the first board level and the free lessons; they have not seen the value yet.",
    customer: false,
  },
};

export function mainCourse(p: PersonaFigures): string {
  const total = p.board_s + p.sign_s + p.theory_s;
  if (total === 0) return "no practice yet";
  const pick: [string, number][] = [
    ["the board", p.board_s],
    ["road signs", p.sign_s],
    ["theory", p.theory_s],
  ];
  pick.sort((a, b) => b[1] - a[1]);
  const [name, secs] = pick[0]!;
  return `${name} (${Math.round((secs / total) * 100)}%)`;
}

export function topChannel(p: PersonaFigures): string {
  const entries = Object.entries(p.channels) as [LearnerChannel, number][];
  if (entries.length === 0) return "–";
  entries.sort((a, b) => b[1] - a[1]);
  const [c, n] = entries[0]!;
  return `${CHANNEL_SAID[c]} (${Math.round((n / p.accounts) * 100)}%)`;
}

// ── Insights: ranked findings, each with its number and one move ─────────

export type Insight = {
  id: string;
  kind: "bleed" | "watch" | "grow";
  segment: Segment | "all";
  title: string;
  body: string;
};

const RANK: Record<Insight["kind"], number> = { bleed: 0, watch: 1, grow: 2 };

export function insightsFrom(input: {
  w: EconWindow;
  learners: SegmentMetrics;
  schools: SegmentMetrics;
  targets: Target[];
  channels?: ChannelMetrics[];
}): Insight[] {
  const { w, learners: L, schools: S, targets } = input;
  const out: Insight[] = [];
  const name = (s: Segment) => (s === "learners" ? "Learner" : "School");

  for (const m of [L, S]) {
    const ltvT = targetFor(targets, m.segment, "ltv_cac");
    if (m.ltvCac !== null && ltvT) {
      if (m.ltvCac < ltvT.target) {
        out.push({
          id: `${m.segment}-ltv-cac`,
          kind: m.ltvCac < ltvT.floor ? "bleed" : "watch",
          segment: m.segment,
          title: `${name(m.segment)} LTV:CAC is ${times(m.ltvCac)}, target ${times(ltvT.target)}`,
          body: `CAC is ${kes(m.cac)}; at an LTV of ${kes(m.ltv)} the target allows ${kes(m.maxCac)}. Cut the costliest channel or lift LTV (price, renewals, margin).`,
        });
      } else if (m.ltvCac >= ltvT.target * 2) {
        out.push({
          id: `${m.segment}-underinvested`,
          kind: "grow",
          segment: m.segment,
          title: `${name(m.segment)}s pay back ${times(m.ltvCac)}: room to spend`,
          body: `You could pay up to ${kes(m.maxCac)} to win one and still meet ${times(ltvT.target)}. Today it costs ${kes(m.cac)}.`,
        });
      }
    }
    const acvT = targetFor(targets, m.segment, "cac_acv");
    if (m.cacAcv !== null && acvT && m.cacAcv > acvT.target) {
      out.push({
        id: `${m.segment}-acv-rule`,
        kind: m.cacAcv > acvT.floor ? "bleed" : "watch",
        segment: m.segment,
        title: `${name(m.segment)} CAC is ${pct(m.cacAcv)} of ACV`,
        body: `The ACV rule says 50% to 75%: ${m.acvBand ? `${kes(m.acvBand[0])} to ${kes(m.acvBand[1])}` : "–"} for an ACV of ${kes(m.acv)}.`,
      });
    }
    const payT = targetFor(targets, m.segment, "payback_months");
    if (m.payback !== null && payT && m.payback > payT.target) {
      const never = m.lifetime !== null && m.payback > m.lifetime;
      out.push({
        id: `${m.segment}-payback`,
        kind: never || m.payback > payT.floor ? "bleed" : "watch",
        segment: m.segment,
        title: `${name(m.segment)} payback is ${months(m.payback)}`,
        body: never
          ? `Longer than they stay (${months(m.lifetime)}): each new ${m.segment === "learners" ? "learner" : "school"} loses money.`
          : `Target ${months(payT.target)}. Lower CAC or raise ARPA.`,
      });
    }
    const gmT = targetFor(targets, m.segment, "gross_margin");
    if (m.grossMargin !== null && gmT && m.grossMargin < gmT.target) {
      out.push({
        id: `${m.segment}-margin`,
        kind: m.grossMargin < gmT.floor ? "bleed" : "watch",
        segment: m.segment,
        title: `${name(m.segment)} gross margin is ${pct(m.grossMargin)}`,
        body: `Fees ${kes(m.fees)} and running costs ${kes(m.running)} take it under ${pct(gmT.target)}.`,
      });
    }
    if (m.quickRatio !== null && m.quickRatio < 1) {
      out.push({
        id: `${m.segment}-shrinking`,
        kind: "bleed",
        segment: m.segment,
        title: `${name(m.segment)} MRR is shrinking (quick ratio ${times(m.quickRatio)})`,
        body: `More MRR left than came in: net ${kes(m.netNewMrr)} in the window.`,
      });
    }
  }

  const e = w.learners.endings;
  if (e.churned > 0) {
    const lost = e.churned - e.graduated;
    if (L.graduatedShare !== null && L.graduatedShare >= 0.5) {
      out.push({
        id: "graduates",
        kind: "grow",
        segment: "learners",
        title: `${pct(L.graduatedShare)} of learners who left had passed or were ready`,
        body: "That churn is success. Ask graduates for an invite and a review, and sell the 3-month pass to learners whose test is further off.",
      });
    }
    if (lost > 0) {
      out.push({
        id: "lost-learners",
        kind: lost / Math.max(e.decided, 1) > 0.3 ? "bleed" : "watch",
        segment: "learners",
        title: `${lost} learner${lost === 1 ? "" : "s"} left without passing or getting ready`,
        body: `That is ${kes(lost * (L.arpa ?? 0))} a month walking out. Remind them before the pass ends and show the levels left.`,
      });
    }
  }
  if (e.offer_decided > 0) {
    out.push({
      id: "offer-renewals",
      kind: e.offer_renewed_list / e.offer_decided < 0.3 ? "watch" : "grow",
      segment: "learners",
      title: `${e.offer_renewed_list} of ${e.offer_decided} offer passes renewed at list price`,
      body: "An offer that does not renew at full price buys sign-ups, not customers. Compare with Pricing set to list.",
    });
  }
  const ab = w.learners.abandoned;
  const abS = w.schools.abandoned;
  const abKes = (ab.kes ?? 0) + (abS.kes ?? 0);
  if (abKes > 0) {
    out.push({
      id: "abandoned",
      kind: "bleed",
      segment: "all",
      title: `${(ab.checkouts ?? 0) + (abS.checkouts ?? 0)} checkouts left unpaid (${kes(abKes)})`,
      body: "People who opened Paystack and never paid. A reminder within the hour and M-Pesa first on the checkout win many back.",
    });
  }
  const refunds =
    (w.learners.cash.refunds ?? 0) + (w.schools.cash.refunds ?? 0);
  if (refunds > 0) {
    out.push({
      id: "refunds",
      kind: "watch",
      segment: "all",
      title: `${kes(refunds)} refunded`,
      body: `${(w.learners.cash.refund_count ?? 0) + (w.schools.cash.refund_count ?? 0)} refunds in the window. Read why on the Payments page.`,
    });
  }
  if (w.schools.lost.length > 0) {
    out.push({
      id: "schools-lost",
      kind: "bleed",
      segment: "schools",
      title: `${w.schools.lost.length} school${w.schools.lost.length === 1 ? "" : "s"} stopped earning`,
      body: `${w.schools.lost
        .slice(0, 3)
        .map((s) => s.name)
        .join(", ")}${w.schools.lost.length > 3 ? " and more" : ""}: ${kes(
        w.schools.lost.reduce((a, s) => a + s.mrr_start, 0),
      )} of MRR. Call them this week.`,
    });
  }
  if (L.acquisition + S.acquisition === 0) {
    out.push({
      id: "no-spend",
      kind: "watch",
      segment: "all",
      title: "No spend typed in for this window",
      body: "CAC, payback and LTV:CAC need what you spent. Add it under Spend (any cadence).",
    });
  }
  for (const c of input.channels ?? []) {
    if (c.ltvCac !== null && c.ltvCac < 1) {
      out.push({
        id: `channel-${c.channel}`,
        kind: "bleed",
        segment: "learners",
        title: `${CHANNEL_SAID[c.channel]} loses money: CAC ${kes(c.cac)}, LTV ${kes(c.ltv)}`,
        body: "Pause it or change the creative and audience; move the budget to the best channel.",
      });
    }
  }
  const best = (input.channels ?? [])
    .filter((c) => c.ltvCac !== null && c.spend > 0)
    .sort((a, b) => (b.ltvCac ?? 0) - (a.ltvCac ?? 0))[0];
  if (best && (best.ltvCac ?? 0) >= 3) {
    out.push({
      id: "best-channel",
      kind: "grow",
      segment: "learners",
      title: `${CHANNEL_SAID[best.channel]} pays back best (${times(best.ltvCac)})`,
      body: `CAC ${kes(best.cac)} against an LTV of ${kes(best.ltv)}: the first place to add budget.`,
    });
  }
  if (L.tooEarly) {
    out.push({
      id: "too-early",
      kind: "watch",
      segment: "learners",
      title: "Too few passes have ended to trust churn yet",
      body: `${e.decided} ended in the window (20 make it steady). Lifetime and LTV use the cap until then; read cohorts for what really happened.`,
    });
  }
  return out.sort((a, b) => RANK[a.kind] - RANK[b.kind]);
}

/** One line per category for the page's header. */
export function verdict(m: SegmentMetrics, targets: Target[]): string {
  const who = m.segment === "learners" ? "A learner" : "A school";
  const t = targetFor(targets, m.segment, "ltv_cac");
  if (m.ltv === null) return `${who}: not enough paid yet to say.`;
  if (!m.cac)
    return `${who} brings ${kes(m.ltv)} over its life; nothing spent to win one in this window.`;
  return `${who} brings ${kes(m.ltv)} and costs ${kes(m.cac)} to win: ${times(m.ltvCac)}${t ? `, target ${times(t.target)}` : ""}.`;
}

// ── The window the filters ask for ──────────────────────────────────────

/** "All time" starts here: before DriveRush's first payment. */
export const EVER_FROM = "2025-01-01";

const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);

export const PERIOD_DAYS: Record<string, number> = {
  all: 90,
  "30": 30,
  "180": 180,
  "365": 365,
};

/**
 * The window's first and last day (Kenyan days): a custom range when both
 * ends are given and in order, else the preset ending today.
 */
export function economicsWindow(
  f: { period: string; from: string; to: string },
  today: string,
): { from: string; to: string; custom: boolean } {
  if (f.from && f.to && f.from <= f.to) {
    const to = f.to > today ? today : f.to;
    const from = f.from > to ? to : f.from;
    // The database takes at most ten years.
    return {
      from: from < addDays(to, -3650) ? addDays(to, -3650) : from,
      to,
      custom: true,
    };
  }
  if (f.period === "ever") return { from: EVER_FROM, to: today, custom: false };
  const days = PERIOD_DAYS[f.period] ?? 90;
  return { from: addDays(today, -(days - 1)), to: today, custom: false };
}

// ── Schools by how they are doing ───────────────────────────────────────

export type SchoolTier =
  "anchor" | "growing" | "steady" | "shrinking" | "quiet";

export const TIER_COPY: Record<SchoolTier, { label: string; move: string }> = {
  anchor: {
    label: "Anchor",
    move: "Top earners: protect them. A call each month, early renewals of the deal.",
  },
  growing: {
    label: "Growing",
    move: "Earning more than at the window's start: ask what works and share it.",
  },
  steady: {
    label: "Steady",
    move: "Earning about the same: help them invite their next class.",
  },
  shrinking: {
    label: "Shrinking",
    move: "Earning less: check the invites waiting and the students who lapsed.",
  },
  quiet: {
    label: "Quiet",
    move: "Earned before, nothing now: call them this week.",
  },
};

/** Anchor: the top fifth by MRR (at least one); then by the trend. */
export function schoolTiers<
  T extends {
    school_id: string;
    mrr_start: number;
    mrr_end: number;
    lifetime_kes: number;
  },
>(schools: T[]): Map<string, SchoolTier> {
  const earning = schools
    .filter((s) => s.mrr_end > 0)
    .sort((a, b) => b.mrr_end - a.mrr_end);
  const anchors = new Set(
    earning
      .slice(0, Math.max(1, Math.floor(earning.length / 5)))
      .map((s) => s.school_id),
  );
  const out = new Map<string, SchoolTier>();
  for (const s of schools) {
    if (s.mrr_end <= 0) {
      if (s.lifetime_kes > 0) out.set(s.school_id, "quiet");
      continue;
    }
    if (anchors.has(s.school_id)) out.set(s.school_id, "anchor");
    else if (s.mrr_end > s.mrr_start * 1.1) out.set(s.school_id, "growing");
    else if (s.mrr_end < s.mrr_start * 0.9) out.set(s.school_id, "shrinking");
    else out.set(s.school_id, "steady");
  }
  return out;
}
