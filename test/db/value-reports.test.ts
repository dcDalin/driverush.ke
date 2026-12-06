/**
 * The value dashboards' reads through the real API (owner, 2026-12-03), as
 * the fixture's people: a school's owner sees its new students, money,
 * branches and a month's report; its admin the same without the money;
 * another school's owner nothing; staff see how learners convert and the
 * money by month. A fresh learner's `offer_shown` goes in like any event.
 * Works on `npm run db:reset` and on the full demo: figures are checked by
 * shape and by who may see them.
 */
import { describe, expect, it } from "vitest";

import { getConversion, getRevenueMonthsAll } from "~/database/console/growth";
import {
  getBranchCompare,
  getEnrolmentWeeks,
  getRevenueMonths,
  getSchoolReport,
} from "~/database/schools/reports";
import { kenyaDay } from "~/lib/daily-drive";
import { kenyaMonth } from "~/lib/school/report";

import { makeAccount, schoolIdBySlug, signInWithPassword } from "./helpers";

/** This week's Monday in Nairobi, `YYYY-MM-DD`. */
function thisMonday() {
  const today = new Date(`${kenyaDay(Date.now())}T00:00:00Z`);
  const back = (today.getUTCDay() + 6) % 7;
  return new Date(today.getTime() - back * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

describe("a school's value, by who reads it", () => {
  it("gives the owner new students, money, branches and a report", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const owner = await signInWithPassword("owner@heltz.test");

    const weeks = await getEnrolmentWeeks(owner, heltz);
    expect(weeks).toHaveLength(12);
    expect(weeks.at(-1)?.week).toBe(thisMonday());
    expect(weeks.map((w) => w.week)).toEqual(
      [...weeks.map((w) => w.week)].sort(),
    );

    const months = await getRevenueMonths(owner, heltz);
    expect(months).toHaveLength(6);
    const now = months!.at(-1)!;
    expect(now.month).toBe(`${kenyaMonth()}-01`);
    // Amina paid KES 700 through Heltz this month (the fixture). What the
    // school earned is what was paid, less Paystack's fees and DriveRush's
    // cut of each pass (Heltz's deal, a percentage, plus any self-enrolment
    // fee), as fixed on each payment.
    expect(now.passes).toBeGreaterThanOrEqual(1);
    const sold = await owner
      .from("payments")
      .select("driverush_share_kes")
      .eq("school_id", heltz)
      .eq("status", "succeeded")
      .gte("settled_at", `${kenyaMonth()}-01T00:00:00+03:00`);
    expect(sold.error).toBeNull();
    const cut = (sold.data ?? []).reduce(
      (sum, p) => sum + p.driverush_share_kes,
      0,
    );
    expect(sold.data).toHaveLength(now.passes);
    expect(now.earned_kes).toBeCloseTo(now.paid_kes - now.fees_kes - cut, 2);

    const compare = await getBranchCompare(owner, heltz);
    const cbd = compare.find((b) => b.name === "Nairobi CBD");
    expect(cbd?.students).toBeGreaterThanOrEqual(1);
    expect(cbd?.earned_kes).not.toBeNull();

    const report = await getSchoolReport(owner, heltz, kenyaMonth());
    expect(report).toMatchObject({
      school_name: "Heltz Driving Academy",
      this_month: true,
      money_shown: true,
    });
    expect(report.enrolled).toBeGreaterThanOrEqual(1);
    expect(report.money?.paid_kes).toBeGreaterThanOrEqual(700);
    expect(report.branches.map((b) => b.name)).toContain("Nairobi CBD");
  });

  it("gives an admin the learning, never the money", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const admin = await signInWithPassword("cbd.admin@heltz.test");
    expect(await getRevenueMonths(admin, heltz)).toBeNull();
    const compare = await getBranchCompare(admin, heltz);
    expect(compare.length).toBeGreaterThanOrEqual(2);
    expect(
      compare.every((b) => b.earned_kes === null && b.sold_kes === null),
    ).toBe(true);
    const report = await getSchoolReport(admin, heltz, kenyaMonth());
    expect(report.money).toBeNull();
    expect(report.money_shown).toBe(false);
    expect(report.branches.every((b) => b.earned_kes === null)).toBe(true);
    expect((await getEnrolmentWeeks(admin, heltz)).length).toBe(12);
  });

  it("refuses another school's owner", async () => {
    const heltz = await schoolIdBySlug("heltz");
    const other = await signInWithPassword("owner@topgear.test");
    await expect(getEnrolmentWeeks(other, heltz)).rejects.toMatchObject({
      code: "42501",
    });
    await expect(getBranchCompare(other, heltz)).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      getSchoolReport(other, heltz, kenyaMonth()),
    ).rejects.toMatchObject({
      code: "42501",
    });
    expect(await getRevenueMonths(other, heltz)).toBeNull();
  });
});

describe("DriveRush's growth, for staff", () => {
  it("gives staff the funnel, offers, channels, schools and money", async () => {
    const su = await signInWithPassword("su@driverush.test");
    const c = await getConversion(su, 30);
    const f = c.funnel;
    // Each step counts who got at least that far.
    expect(f.signups).toBeGreaterThanOrEqual(f.started);
    expect(f.started).toBeGreaterThanOrEqual(f.offered);
    expect(f.offered).toBeGreaterThanOrEqual(f.checkout);
    expect(f.checkout).toBeGreaterThanOrEqual(f.paid);
    expect(c.surfaces.map((s) => s.surface)).toContain("board_wall");
    expect(c.channels.map((x) => x.channel)).toEqual([
      "school_invite",
      "school_bulk",
      "school_code",
      "friend",
      "ads_meta",
      "ads_tiktok",
      "campaign",
      "direct",
    ]);
    expect(Array.isArray(c.campaigns)).toBe(true);
    expect(c.schools.map((s) => s.name)).toContain("Heltz Driving Academy");
    const months = await getRevenueMonthsAll(su, 6);
    expect(months).toHaveLength(6);
    expect(months.at(-1)?.school_passes).toBeGreaterThanOrEqual(1);
  });

  it("refuses a school's owner", async () => {
    const owner = await signInWithPassword("owner@heltz.test");
    await expect(getConversion(owner, 30)).rejects.toMatchObject({
      code: "42501",
    });
    await expect(getRevenueMonthsAll(owner)).rejects.toMatchObject({
      code: "42501",
    });
  });
});

describe("offer_shown, a learner event", () => {
  it("is taken in from a phone, and a bad surface is refused", async () => {
    const { client } = await makeAccount("offer");
    const now = Date.now();
    const good = crypto.randomUUID();
    const bad = crypto.randomUUID();
    const { data, error } = await client.rpc("record_learner_events", {
      p_sent_at: new Date(now).toISOString(),
      p_events: [
        {
          id: good,
          kind: "offer_shown",
          at: now - 1000,
          payload: { surface: "lesson_wall" },
        },
        {
          id: bad,
          kind: "offer_shown",
          at: now - 500,
          payload: { surface: "billboard" },
        },
      ],
    });
    expect(error).toBeNull();
    const answer = data as {
      accepted: string[];
      rejected: { id: string; reason: string }[];
    };
    expect(answer.accepted).toEqual([good]);
    expect(answer.rejected).toEqual([{ id: bad, reason: "bad_event" }]);
  });
});
