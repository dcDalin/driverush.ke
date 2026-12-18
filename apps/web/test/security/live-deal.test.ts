/**
 * Pen test: the live deal's switches (owner, 2026-12-18), as an attacker
 * with an account who writes the requests by hand. Switching live classes
 * on changes what DriveRush keeps of every pass, so only the school's owner
 * (on their dashboard) and DriveRush staff (in the console) may, and only
 * for a school ready to take money.
 *
 * Each case checks the database, not only the answer: no new deal.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { serviceClient } from "../db/helpers";
import { remixFields, signInCookies } from "../routes/harness";
import {
  newSchool,
  postConsole,
  postSchool,
  rawPost,
  stubNetwork,
} from "./support";

let heltz = "";
const cookie: Record<string, string> = {};

/** How many deals a school has had: a switch that got through adds one. */
async function dealCount(schoolId: string) {
  const { count } = await serviceClient()
    .from("school_deals")
    .select("id", { count: "exact", head: true })
    .eq("school_id", schoolId);
  return count ?? 0;
}

const post = (schoolId: string, fields: Record<string, unknown>, who: string) =>
  postSchool(
    schoolId,
    rawPost(
      `/school/${schoolId}`,
      Object.entries(remixFields(fields)),
      cookie[who] ?? who,
    ),
  );

beforeAll(async () => {
  stubNetwork();
  const { data } = await serviceClient()
    .from("schools")
    .select("id")
    .eq("slug", "heltz")
    .single();
  heltz = data!.id;
  for (const email of [
    "admin@driverush.test",
    "owner@topgear.test",
    "westlands.admin@heltz.test",
    "amina@learner.test",
  ]) {
    cookie[email] = await signInCookies(email);
  }
});

afterAll(() => vi.unstubAllGlobals());

describe("who may switch live classes", () => {
  it("a school's admin cannot switch them on", async () => {
    const before = await dealCount(heltz);
    const res = await post(
      heltz,
      { intent: "set-live", on: "on" },
      "westlands.admin@heltz.test",
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await dealCount(heltz)).toBe(before);
  });

  it("another school's owner cannot switch them on for Heltz", async () => {
    const before = await dealCount(heltz);
    const res = await post(
      heltz,
      { intent: "set-live", on: "on" },
      "owner@topgear.test",
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await dealCount(heltz)).toBe(before);
  });

  it("staff cannot use the owner's switch on the dashboard", async () => {
    const before = await dealCount(heltz);
    const res = await post(
      heltz,
      { intent: "set-live", on: "on" },
      "admin@driverush.test",
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await dealCount(heltz)).toBe(before);
  });

  it("a learner cannot use staff's switch in the console", async () => {
    const before = await dealCount(heltz);
    const res = await postConsole(
      rawPost(
        "/console",
        Object.entries(
          remixFields({
            intent: "set-school-live",
            schoolId: heltz,
            livePercent: 20,
          }),
        ),
        cookie["amina@learner.test"],
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await dealCount(heltz)).toBe(before);
  });
});

describe("only a school ready to take money", () => {
  it("an owner without an approved bank cannot switch them on, nor can staff", async () => {
    const school = await newSchool("live");
    const before = await dealCount(school.schoolId);
    const mine = await postSchool(
      school.schoolId,
      rawPost(
        `/school/${school.schoolId}`,
        Object.entries(remixFields({ intent: "set-live", on: "on" })),
        school.ownerCookie,
      ),
    );
    expect(mine.status).toBeGreaterThanOrEqual(400);
    const staff = await postConsole(
      rawPost(
        "/console",
        Object.entries(
          remixFields({
            intent: "set-school-live",
            schoolId: school.schoolId,
            livePercent: 10,
          }),
        ),
        school.staffCookie,
      ),
    );
    expect(staff.status).toBeGreaterThanOrEqual(400);
    expect(await dealCount(school.schoolId)).toBe(before);
  });
});
