/**
 * The dashboards' numbers (owner, 2026-12-03): a school sees enrolment,
 * revenue and its branches side by side, and a monthly report to print or
 * keep as a spreadsheet; DriveRush staff see how learners become paying
 * ones (Growth).
 *
 *   - Heltz's owner: New students and Passes sold on the overview, the
 *     branches side by side (sorted by a tap), the month's report with its
 *     money, printed and downloaded;
 *   - a Heltz branch admin: the same learning, never the money;
 *   - staff: the funnel, where offers work, how buyers came, the money by
 *     month and the schools.
 */
import { readFile } from "node:fs/promises";

import { open } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { say } from "../../support/teach";

test("an owner reads the trends, the branches side by side and the month's report", async ({
  as,
}) => {
  const base = `/school/${await schoolId("heltz")}`;
  const owner = await as("owner@heltz.test");
  await say(
    owner,
    "Owner",
    "The overview: new students a week, and the passes sold and earned",
  );
  await open(owner, base);
  await expect(
    owner.getByRole("heading", { name: "New students" }),
  ).toBeVisible();
  await expect(
    owner.getByRole("heading", { name: "Passes sold and earned" }),
  ).toBeVisible();

  await say(
    owner,
    "Owner",
    "Branches: side by side, money included; a tap on a column sorts by it",
  );
  await open(owner, `${base}/branches`);
  const compare = owner.getByRole("table", { name: "Branches side by side" });
  await expect(compare).toContainText("Nairobi CBD");
  await expect(compare).toContainText("Westlands");
  await expect(
    compare.getByRole("button", { name: "Sort by you earned" }),
  ).toBeVisible();
  await compare.getByRole("button", { name: "Sort by students" }).click();
  await expect(owner).toHaveURL(/bsort=students/);
  await expect(
    compare.getByRole("columnheader", { name: "Sort by students" }),
  ).toHaveAttribute("aria-sort", "descending");

  await say(
    owner,
    "Owner",
    "Reports: the month in figures and the money; printed, only the report shows",
  );
  await open(owner, `${base}/reports`);
  await expect(
    owner.getByRole("heading", { name: "The month in figures" }),
  ).toBeVisible();
  await expect(owner.getByRole("heading", { name: "Money" })).toBeVisible();
  await owner.emulateMedia({ media: "print" });
  await expect(
    owner.getByRole("heading", { name: "The month in figures" }),
  ).toBeVisible();
  await expect(owner.getByRole("link", { name: "Download CSV" })).toBeHidden();
  await owner.emulateMedia({ media: "screen" });

  await say(
    owner,
    "Owner",
    "Downloads the month as a spreadsheet, money rows in",
  );
  const [download] = await Promise.all([
    owner.waitForEvent("download"),
    owner.getByRole("link", { name: "Download CSV" }).click(),
  ]);
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv).toContain("Heltz Driving Academy");
  expect(csv).toContain("Passes sold");
  expect(csv).toContain("Learners paid (KES)");
  expect(csv).toContain("You earned (KES)");
});

test("a branch admin sees the learning, never the money", async ({ as }) => {
  const base = `/school/${await schoolId("heltz")}`;
  const admin = await as("cbd.admin@heltz.test");
  await say(admin, "Branch admin", "The overview: new students, but no money");
  await open(admin, base);
  await expect(
    admin.getByRole("heading", { name: "New students" }),
  ).toBeVisible();
  await expect(
    admin.getByRole("heading", { name: "Passes sold and earned" }),
  ).toHaveCount(0);

  await say(
    admin,
    "Branch admin",
    "Branches side by side without what each earned; the report without money",
  );
  await open(admin, `${base}/branches`);
  const compare = admin.getByRole("table", { name: "Branches side by side" });
  await expect(compare).toContainText("Nairobi CBD");
  await expect(compare).toContainText("Westlands");
  await expect(
    compare.getByRole("button", { name: "Sort by you earned" }),
  ).toHaveCount(0);
  await open(admin, `${base}/reports`);
  await expect(
    admin.getByRole("heading", { name: "The month in figures" }),
  ).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Money" })).toHaveCount(0);
  const csvHref = await admin
    .getByRole("link", { name: "Download CSV" })
    .getAttribute("href");
  const csv = await (await admin.request.get(csvHref!)).text();
  expect(csv).toContain("Passes sold");
  expect(csv).not.toContain("(KES)");
});

test("staff read how learners become paying ones", async ({ as }) => {
  const staff = await as("admin@driverush.test");
  await say(
    staff,
    "DriveRush staff",
    "Growth: the funnel, where offers work, how buyers came, the money, the schools",
  );
  await open(staff, "/console/growth");
  await expect(staff.getByRole("heading", { name: "Growth" })).toBeVisible();
  await expect(staff.getByLabel("The funnel")).toBeVisible();
  for (const table of [
    "Where offers work",
    "How buyers came",
    "Money by month",
    "Schools ranked",
  ]) {
    await expect(staff.getByRole("table", { name: table })).toBeVisible();
  }
  await expect(
    staff.getByRole("table", { name: "Schools ranked" }),
  ).toContainText("Heltz Driving Academy");
});
