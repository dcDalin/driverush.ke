import { describe, expect, it } from "vitest";

import {
  type Breakdown,
  type EconWindow,
  PERSONAS,
  type Target,
} from "~/database/console/unit-economics";

import {
  bridge,
  channelMetrics,
  insightsFrom,
  kes,
  learnerMetrics,
  METRICS,
  monthlyRate,
  PERSONA_COPY,
  plugIn,
  schoolMetrics,
  scorecard,
  toneFor,
  verdict,
  whatIf,
} from "./unit-economics";

const TARGETS: Target[] = [
  {
    segment: "learners",
    metric: "ltv_cac",
    direction: "higher",
    target: 6,
    floor: 3,
    low: null,
  },
  {
    segment: "learners",
    metric: "cac_acv",
    direction: "lower",
    target: 0.75,
    floor: 1,
    low: 0.5,
  },
  {
    segment: "learners",
    metric: "payback_months",
    direction: "lower",
    target: 1,
    floor: 3,
    low: null,
  },
  {
    segment: "learners",
    metric: "gross_margin",
    direction: "higher",
    target: 0.7,
    floor: 0.5,
    low: null,
  },
  {
    segment: "learners",
    metric: "quick_ratio",
    direction: "higher",
    target: 4,
    floor: 1,
    low: null,
  },
  {
    segment: "learners",
    metric: "lost_churn",
    direction: "lower",
    target: 0.5,
    floor: 0.7,
    low: null,
  },
  {
    segment: "schools",
    metric: "ltv_cac",
    direction: "higher",
    target: 6,
    floor: 3,
    low: null,
  },
  {
    segment: "schools",
    metric: "nrr",
    direction: "higher",
    target: 1,
    floor: 0.9,
    low: null,
  },
];

const MOVES = {
  new: 0,
  reactivated: 0,
  expansion: 0,
  contraction: 0,
  churned: 0,
};

/** A month of 10 learners at KES 1,000 and 2 schools at KES 5,000. */
function window(over: Partial<EconWindow> = {}): EconWindow {
  return {
    from: "2026-11-01",
    to: "2026-11-30",
    days: 30,
    elapsed_days: 30,
    split: { by: "accounts", acquisition_learners: 0.5, running_learners: 0.5 },
    learners: {
      mrr_start: 8000,
      mrr_end: 10000,
      accounts_start: 8,
      accounts_end: 10,
      movements: { ...MOVES, new: 4000, churned: 2000 },
      revenue: 10000,
      fees: 300,
      passes_sold: 10,
      offer_passes: 0,
      long_passes: 0,
      new_accounts: 4,
      paid_new_accounts: 2,
      signups: 40,
      endings: {
        decided: 20,
        pending: 0,
        decided_months: 20,
        renewed: 10,
        renewed_list: 10,
        churned: 10,
        graduated: 6,
        offer_decided: 0,
        offer_renewed_list: 0,
      },
      acq_own: 1500,
      acq_shared: 500,
      paid_spend: 1500,
      run_own: 0,
      run_shared: 700,
      cash: {
        at_list: 10000,
        offer_lost: 0,
        paid: 10000,
        school_share: 0,
        refunds: 0,
        refund_count: 0,
        fees: 300,
      },
      abandoned: {},
    },
    schools: {
      mrr_start: 10000,
      mrr_end: 10000,
      accounts_start: 2,
      accounts_end: 2,
      movements: { ...MOVES },
      lost_accounts: 0,
      retained_mrr: 10000,
      revenue: 10000,
      passes_sold: 30,
      code_joined_passes: 3,
      self_enrol_kes: 582,
      new_accounts: 1,
      new_learners: 4,
      handed_over: 1,
      acq_own: 4000,
      acq_shared: 500,
      run_own: 0,
      run_shared: 300,
      cash: {
        at_list: 25000,
        paid: 25000,
        school_share: 15000,
        refunds: 0,
        refund_count: 0,
      },
      abandoned: {},
      lost: [],
    },
    shared: { acquisition: 1000, running: 1000 },
    ...over,
  };
}

describe("unit economics, learners", () => {
  const m = learnerMetrics({ w: window(), capMonths: 24, targets: TARGETS });

  it("works out MRR, ARR and ARPA from the snapshot", () => {
    expect(m.mrr).toBe(10000);
    expect(m.arr).toBe(120000);
    expect(m.arpa).toBe(1000);
  });

  it("counts churn per pass month and splits graduates from the lost", () => {
    expect(m.churn).toBe(0.5);
    expect(m.lostChurn).toBe(0.2);
    expect(m.graduatedShare).toBe(0.6);
    expect(m.renewalRate).toBe(0.5);
    expect(m.lifetime).toBe(2);
    expect(m.tooEarly).toBe(false);
  });

  it("takes Paystack fees and running costs off for the margin, then LTV", () => {
    expect(m.grossMargin).toBeCloseTo(0.9);
    expect(m.ltv).toBeCloseTo(1800);
  });

  it("works out CAC, ACV, the ratios and the payback", () => {
    expect(m.cac).toBe(500);
    expect(m.paidCac).toBe(750);
    expect(m.costPerSignup).toBe(50);
    expect(m.acv).toBe(2000);
    expect(m.cacAcv).toBe(0.25);
    expect(m.ltvCac).toBeCloseTo(3.6);
    expect(m.payback).toBeCloseTo(500 / 900);
    expect(m.contribution).toBeCloseTo(1300);
    expect(m.maxCac).toBeCloseTo(300);
    expect(m.acvBand).toEqual([1000, 1500]);
    expect(m.quickRatio).toBe(2);
    expect(m.netNewMrr).toBe(2000);
  });

  it("caps the lifetime and says too early with few endings", () => {
    const w = window();
    w.learners.endings = {
      ...w.learners.endings,
      decided: 3,
      decided_months: 3,
      churned: 0,
      graduated: 0,
      renewed: 3,
    };
    const x = learnerMetrics({ w, capMonths: 12, targets: TARGETS });
    expect(x.lifetime).toBe(12);
    expect(x.capped).toBe(true);
    expect(x.tooEarly).toBe(true);
    expect(x.acv).toBe(12000);
  });

  it("says nothing it cannot divide", () => {
    const w = window();
    w.learners.accounts_end = 0;
    w.learners.new_accounts = 0;
    const x = learnerMetrics({ w, capMonths: 24, targets: TARGETS });
    expect(x.arpa).toBeNull();
    expect(x.ltv).toBeNull();
    expect(x.cac).toBeNull();
    expect(x.ltvCac).toBeNull();
    expect(kes(x.arpa)).toBe("–");
  });
});

describe("unit economics, schools", () => {
  it("annualises ACV, carries no Paystack fee, and reads NRR", () => {
    const s = schoolMetrics({ w: window(), capMonths: 24, targets: TARGETS });
    expect(s.arpa).toBe(5000);
    expect(s.acv).toBe(60000);
    expect(s.fees).toBe(0);
    expect(s.grossMargin).toBeCloseTo(0.97);
    expect(s.nrr).toBe(1);
    expect(s.churn).toBe(0);
    expect(s.lifetime).toBe(24);
    expect(s.cac).toBe(4500);
    expect(s.ltvCac).toBeCloseTo((5000 * 0.97 * 24) / 4500);
  });

  it("turns a window's lost schools into a monthly rate", () => {
    expect(monthlyRate(0.5, 30.4375)).toBeCloseTo(0.5);
    expect(monthlyRate(0.19, 91.3125)).toBeCloseTo(1 - Math.cbrt(0.81));
    expect(monthlyRate(1, 10)).toBe(1);
    expect(monthlyRate(0.1, 0)).toBeNull();
    const w = window();
    w.schools.lost_accounts = 1;
    w.schools.accounts_start = 4;
    const s = schoolMetrics({ w, capMonths: 24, targets: TARGETS });
    expect(s.churn).toBeCloseTo(monthlyRate(0.25, 30)!);
  });
});

describe("targets", () => {
  it("grades both ways, with the floor between amber and red", () => {
    const higher = TARGETS[0]!;
    const lower = TARGETS[2]!;
    expect(toneFor(7, higher)).toBe("good");
    expect(toneFor(4, higher)).toBe("warn");
    expect(toneFor(2, higher)).toBe("bad");
    expect(toneFor(0.5, lower)).toBe("good");
    expect(toneFor(2, lower)).toBe("warn");
    expect(toneFor(4, lower)).toBe("bad");
    expect(toneFor(null, higher)).toBe("none");
  });

  it("marks CAC under the ACV band as room to spend", () => {
    const m = learnerMetrics({ w: window(), capMonths: 24, targets: TARGETS });
    const acv = scorecard(m, TARGETS).find(
      (r) => r.target.metric === "cac_acv",
    )!;
    expect(acv.value).toBe(0.25);
    expect(acv.tone).toBe("good");
    expect(acv.under).toBe(true);
  });
});

describe("what if", () => {
  it("uses the same formulas as the page", () => {
    const x = whatIf({
      arpa: 1000,
      churn: 0.5,
      grossMargin: 0.9,
      cac: 500,
      capMonths: 24,
      segment: "learners",
    });
    expect(x.ltv).toBeCloseTo(1800);
    expect(x.ltvCac).toBeCloseTo(3.6);
    expect(x.acv).toBe(2000);
    expect(x.payback).toBeCloseTo(500 / 900);
    const s = whatIf({
      arpa: 5000,
      churn: 0,
      grossMargin: 1,
      cac: 0,
      capMonths: 12,
      segment: "schools",
    });
    expect(s.lifetime).toBe(12);
    expect(s.acv).toBe(60000);
    expect(s.ltvCac).toBeNull();
  });
});

describe("the bridge", () => {
  it("starts at list price and ends with what DriveRush keeps", () => {
    const steps = bridge(window(), "learners");
    expect(steps[0]!.label).toBe("At list price");
    expect(steps.at(-1)!.value).toBeCloseTo(10000 - 300 - 2000 - 700);
    expect(steps.some((s) => s.key === "share")).toBe(false);
    const school = bridge(window(), "schools");
    expect(school.at(-1)!.value).toBeCloseTo(25000 - 15000 - 4500 - 300);
  });
});

describe("insights", () => {
  it("ranks bleeds first and names the move", () => {
    const w = window();
    w.learners.abandoned = { checkouts: 3, people: 3, kes: 3600 };
    w.schools.lost = [{ school_id: "x", name: "Rocky", mrr_start: 2000 }];
    const L = learnerMetrics({ w, capMonths: 24, targets: TARGETS });
    const S = schoolMetrics({ w, capMonths: 24, targets: TARGETS });
    const found = insightsFrom({
      w,
      learners: L,
      schools: S,
      targets: TARGETS,
    });
    expect(found[0]!.kind).toBe("bleed");
    expect(found.map((i) => i.id)).toEqual(
      expect.arrayContaining([
        "learners-ltv-cac",
        "abandoned",
        "schools-lost",
        "graduates",
        "lost-learners",
      ]),
    );
    expect(found.find((i) => i.id === "learners-ltv-cac")!.body).toContain(
      "KES 300",
    );
  });

  it("calls a channel that loses money, and the best one", () => {
    const L = learnerMetrics({ w: window(), capMonths: 24, targets: TARGETS });
    const b: Breakdown = {
      channels: [
        {
          channel: "ads_tiktok",
          spend: 4000,
          signups: 20,
          new_accounts: 1,
          accounts_end: 1,
          mrr_end: 1000,
          revenue: 1000,
          fees: 0,
          decided: 2,
          decided_months: 2,
          churned: 2,
          graduated: 0,
        },
        {
          channel: "ads_meta",
          spend: 1000,
          signups: 20,
          new_accounts: 4,
          accounts_end: 4,
          mrr_end: 4000,
          revenue: 4000,
          fees: 0,
          decided: 4,
          decided_months: 4,
          churned: 1,
          graduated: 1,
        },
      ],
      schools: [],
      cohorts: { learners: [], schools: [] },
    };
    const channels = channelMetrics(b, L, 24);
    const found = insightsFrom({
      w: window(),
      learners: L,
      schools: schoolMetrics({ w: window(), capMonths: 24, targets: TARGETS }),
      targets: TARGETS,
      channels,
    });
    expect(
      found.some((i) => i.id === "channel-ads_tiktok" && i.kind === "bleed"),
    ).toBe(true);
    expect(found.find((i) => i.id === "best-channel")!.title).toContain("Meta");
  });

  it("asks for spend when none is typed in", () => {
    const w = window();
    w.learners.acq_own = 0;
    w.learners.acq_shared = 0;
    w.schools.acq_own = 0;
    w.schools.acq_shared = 0;
    const L = learnerMetrics({ w, capMonths: 24, targets: TARGETS });
    const S = schoolMetrics({ w, capMonths: 24, targets: TARGETS });
    expect(
      insightsFrom({ w, learners: L, schools: S, targets: TARGETS }).some(
        (i) => i.id === "no-spend",
      ),
    ).toBe(true);
    expect(verdict(L, TARGETS)).toContain("nothing spent");
  });
});

describe("the words", () => {
  it("explains every metric with this window's numbers", () => {
    const m = learnerMetrics({ w: window(), capMonths: 24, targets: TARGETS });
    for (const info of Object.values(METRICS)) {
      expect(info.short.length).toBeGreaterThan(10);
      expect(info.formula.length).toBeGreaterThan(3);
      expect(plugIn(info.id, m)).not.toMatch(/undefined|NaN/);
    }
    expect(plugIn("ltv", m)).toBe("KES 1,000 × 90% × 2.0 months = KES 1,800");
  });

  it("has every persona, and no em dash anywhere", () => {
    for (const p of PERSONAS) expect(PERSONA_COPY[p].label).toBeTruthy();
    const text = JSON.stringify([METRICS, PERSONA_COPY]);
    expect(text).not.toContain("—");
  });
});
