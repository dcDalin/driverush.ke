/**
 * A school's deal with DriveRush through the data layer (owner, 2026-12-03),
 * as each person, on the real local stack: staff create a school with its
 * deal and change it, the school's team reads its own deals only, only the
 * owner says they read one, and the database's refusals come back as
 * sentences. Fresh schools (`db-…`) and accounts (`@vitest.test`) only.
 */
import { describe, expect, it } from "vitest";

import {
  acknowledgeDeal,
  getDealTerms,
  listSchoolDeals,
  setSchoolDeal,
} from "~/database/billing/deals";
import * as consoleDb from "~/database/console/mutations";
import { currentDeal, kenyaToday } from "~/lib/payments/deal";

import {
  acceptInvite,
  makeAccount,
  schoolIdBySlug,
  signInWithPassword,
} from "./helpers";

describe("a school's deal", () => {
  const slug = `db-${crypto.randomUUID().slice(0, 6)}`;
  let schoolId = "";
  let ownerEmail = "";

  it("comes with a new school: the cut staff chose, for its term", async () => {
    const staff = await signInWithPassword("admin@driverush.test");
    const owner = await makeAccount("deal-owner");
    ownerEmail = owner.email;
    const made = await consoleDb.createSchool(staff, {
      name: "Deal School",
      slug,
      ownerEmail,
      shareKes: 450,
      months: 3,
    });
    expect(made.error).toBeNull();
    schoolId = made.data!;
    const deals = await listSchoolDeals(staff, schoolId);
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({
      driverush_share_kes: 450,
      starts_on: kenyaToday(),
    });
    const months =
      (Date.parse(deals[0]!.ends_on) - Date.parse(deals[0]!.starts_on)) / 864e5;
    expect(months).toBeGreaterThanOrEqual(89);
    expect(months).toBeLessThanOrEqual(92);
  });

  it("is changed by staff with a new deal, never by anyone else", async () => {
    const staff = await signInWithPassword("admin@driverush.test");
    const changed = await setSchoolDeal(staff, {
      schoolId,
      shareKes: 600,
      months: 6,
      note: "Busy season.",
    });
    expect(changed.error).toBeNull();
    const deals = await listSchoolDeals(staff, schoolId);
    expect(deals).toHaveLength(2);
    expect(currentDeal(deals)?.driverush_share_kes).toBe(600);

    const learner = await signInWithPassword("esther@learner.test");
    expect(
      (await setSchoolDeal(learner, { schoolId, shareKes: 50, months: 6 }))
        .error,
    ).toBe("You cannot do that here.");
    expect(
      (await setSchoolDeal(staff, { schoolId, shareKes: 20, months: 6 })).error,
    ).toBe("DriveRush's share is KES 50 to KES 800 a pass.");
    expect(
      (
        await setSchoolDeal(staff, {
          schoolId,
          shareKes: 300,
          months: 6,
          startsOn: "2020-01-01",
        })
      ).error,
    ).toMatch(/never in the past/);
  });

  it("is read by the school's own people only", async () => {
    await acceptInvite(ownerEmail, schoolId);
    const owner = await signInWithPassword(ownerEmail);
    expect(await listSchoolDeals(owner, schoolId)).toHaveLength(2);
    const heltz = await schoolIdBySlug("heltz");
    expect(await listSchoolDeals(owner, heltz)).toHaveLength(0);
    const heltzAdmin = await signInWithPassword("cbd.admin@heltz.test");
    expect(
      (await listSchoolDeals(heltzAdmin, heltz)).length,
    ).toBeGreaterThanOrEqual(1);
    expect(await listSchoolDeals(heltzAdmin, schoolId)).toHaveLength(0);
  });

  it("is said read by its owner only", async () => {
    const staff = await signInWithPassword("admin@driverush.test");
    const deal = currentDeal(await listSchoolDeals(staff, schoolId))!;
    expect((await acknowledgeDeal(staff, deal.id)).error).toBe(
      "You cannot do that here.",
    );
    const owner = await signInWithPassword(ownerEmail);
    expect((await acknowledgeDeal(owner, deal.id)).error).toBeNull();
    const read = currentDeal(await listSchoolDeals(owner, schoolId));
    expect(read?.acknowledged_at).not.toBeNull();
  });

  it("follows the plan's terms", async () => {
    const terms = await getDealTerms(
      await signInWithPassword("esther@learner.test"),
    );
    expect(terms).toEqual({
      minSchoolShareKes: 50,
      months: 6,
      defaultShareKes: 300,
    });
  });
});
