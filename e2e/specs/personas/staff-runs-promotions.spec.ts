/**
 * Paid promotions, run by DriveRush staff from the console (owner,
 * 2026-12-03: no ad networks, only ads and exclusive liveries DriveRush
 * sells itself):
 *
 *   - staff add the company paying (an advertiser), make an ad for it with
 *     one place (a billboard), find it cannot go live without its picture,
 *     upload the picture and switch it on;
 *   - a free learner's app is told of it at once (`/api/promos`, what the
 *     scenes draw from);
 *   - staff switch it off, then archive it; it stays in the records, and the
 *     learner's app no longer has it;
 *   - archiving the advertiser switches everything of theirs off.
 *
 * What a learner sees of an ad in a 3D scene is in `ads.spec.ts`. What the
 * run makes (advertisers "E2E …", promotions `e2e-…`) is removed after it.
 */
import { newLearner } from "../../support/flows";
import { expect, test } from "../../support/personas";
import { logoPng } from "../../support/school-flows";
import { say } from "../../support/teach";

type ShownPromo = { slug: string; title: string };

test("staff sell an ad: an advertiser, its picture, on, off and archived", async ({
  as,
  person,
  db,
}) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const advertiser = `E2E Matatu Tyres ${stamp}`;
  const title = `E2E Tyres billboard ${stamp}`;
  const slug = `e2e-${stamp}`;

  const staff = await as("admin@driverush.test");
  await say(
    staff,
    "DriveRush staff",
    "Adds the company that pays for the ad: an advertiser",
  );
  await staff.goto("/console/promos/advertisers/new");
  const adv = staff.getByRole("dialog");
  await adv.getByLabel("Name").fill(advertiser);
  await adv.getByLabel("Contact email (optional)").fill("ads@e2e.test");
  await adv.getByRole("button", { name: "Add advertiser" }).click();
  await expect(staff.getByText("Advertiser saved.")).toBeVisible();

  await say(
    staff,
    "DriveRush staff",
    "Makes an ad for them, shown on the street's billboard; it starts off",
  );
  await staff.goto("/console/promos/new");
  const make = staff.getByRole("dialog");
  await make.getByLabel("Kind").click();
  await staff.getByRole("option", { name: "Ad", exact: true }).click();
  await make.getByLabel("Advertiser").click();
  await staff.getByRole("option", { name: advertiser }).click();
  await make.getByLabel("Title").fill(title);
  await make.getByLabel("Short name").fill(slug);
  await make.getByRole("checkbox", { name: /^Billboard/ }).check();
  await make.getByRole("button", { name: "Make it" }).click();
  await expect(staff.getByText(/Saved, switched off/)).toBeVisible();
  await expect(staff).toHaveURL(/\/console\/promos\/[0-9a-f-]{36}/);
  const promoId = staff.url().match(/promos\/([0-9a-f-]{36})/)?.[1] ?? "";

  // On the list: switching it on before its picture is refused.
  await say(
    staff,
    "DriveRush staff",
    "Tries to switch it on: it needs its picture first",
  );
  await staff.goto(`/console/promos?q=${encodeURIComponent(title)}`);
  await staff.getByRole("switch", { name: `Switch ${title} on` }).click();
  await expect(staff.getByText(/It needs its pictures first/)).toBeVisible();

  await say(staff, "DriveRush staff", "Uploads the billboard's picture");
  await staff.goto(`/console/promos/${promoId}`);
  const modal = staff.getByRole("dialog");
  const billboard = modal.locator("form", {
    has: staff.locator("#promo-file-billboard"),
  });
  await billboard.locator("#promo-file-billboard").setInputFiles({
    name: "billboard.png",
    mimeType: "image/png",
    buffer: await logoPng(),
  });
  await billboard.getByRole("button", { name: "Upload" }).click();
  await expect(staff.getByText("Picture saved.")).toBeVisible();
  await expect(modal.getByAltText("Billboard now")).toBeVisible();

  await say(staff, "DriveRush staff", "Switches it on from the list");
  await staff.goto(`/console/promos?q=${encodeURIComponent(title)}`);
  await staff.getByRole("switch", { name: `Switch ${title} on` }).click();
  await expect(staff.getByText("Switched on.")).toBeVisible();
  await expect(
    staff.getByRole("switch", { name: `Switch ${title} off` }),
  ).toBeVisible();

  // A free learner's app reads the list of promotions shown now.
  const learner = await person();
  await learner.goto("/guides");
  await newLearner(learner, "sees-ad");
  const shown = async () => {
    const res = await learner.request.get("/api/promos");
    expect(res.ok()).toBe(true);
    const body = (await res.json()) as { promos: ShownPromo[] };
    return body.promos.map((p) => p.slug);
  };
  await say(
    learner,
    "Learner",
    "Their app is told of the new ad, for the street scenes to draw",
  );
  expect(await shown()).toContain(slug);

  await say(staff, "DriveRush staff", "The deal ends: switches it off");
  await staff.getByRole("switch", { name: `Switch ${title} off` }).click();
  await expect(staff.getByText("Switched off.")).toBeVisible();
  expect(await shown()).not.toContain(slug);

  await say(
    staff,
    "DriveRush staff",
    "Archives it: off, and kept in the records with its history",
  );
  await staff.goto(`/console/promos/${promoId}`);
  // Once shown, a promotion is archived, never deleted.
  await expect(
    staff.getByRole("dialog").getByRole("link", { name: "Delete" }),
  ).toHaveCount(0);
  await staff
    .getByRole("dialog")
    .getByRole("link", { name: "Archive" })
    .click();
  await staff
    .getByRole("dialog")
    .getByRole("button", { name: "Archive" })
    .click();
  await expect(staff.getByText(/Archived. It is off/)).toBeVisible();
  const { data: kept } = await db
    .from("promos")
    .select("active, archived_at")
    .eq("id", promoId)
    .single();
  expect(kept?.active).toBe(false);
  expect(kept?.archived_at).not.toBeNull();
  const { count } = await db
    .from("promo_audit_events")
    .select("id", { count: "exact", head: true })
    .eq("promo_id", promoId);
  expect(count ?? 0).toBeGreaterThan(2);

  await say(
    staff,
    "DriveRush staff",
    "The company stops paying: archives the advertiser",
  );
  const { data: row } = await db
    .from("advertisers")
    .select("id")
    .eq("name", advertiser)
    .single();
  await staff.goto(`/console/promos/advertisers/${row?.id}/archive`);
  await staff
    .getByRole("dialog")
    .getByRole("button", { name: "Archive" })
    .click();
  await expect(staff.getByText(/Advertiser archived/)).toBeVisible();
});
