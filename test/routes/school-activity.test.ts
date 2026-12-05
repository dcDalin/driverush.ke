/**
 * A school's audit trail through its routes (owner, 2026-11-30): the owner
 * reads everything on the Activity page, an admin what they did, another
 * school's owner nothing; a student's page shows their history and how they
 * joined. Needs the local stack with the fixture (`npm run db:reset`).
 */
import { beforeAll, describe, expect, it } from "vitest";

import { addStudent } from "~/database/schools/mutations";
import { loader as activityLoader } from "~/routes/school/activity";
import { loader as studentLoader } from "~/routes/school/student";

import {
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  signInWithPassword,
} from "../db/helpers";
import { getRequest, routeArgs, run, signInCookies } from "./harness";

let heltz = "";
let added = "";
const email = `activity-${crypto.randomUUID().slice(0, 8)}@routes.test`;

beforeAll(async () => {
  heltz = await schoolIdBySlug("heltz");
  // The Westlands admin adds a student to Nairobi CBD (another branch).
  const admin = await signInWithPassword("westlands.admin@heltz.test");
  const result = await addStudent(
    admin,
    await seededBranchId("heltz", "Nairobi CBD"),
    email,
  );
  expect(result.error).toBeNull();
  added = result.data!;
});

/** The page with its streamed list merged in; null when it is refused. */
const loadActivity = async (who: string, search = "") => {
  const res = await run(() =>
    activityLoader(
      routeArgs({
        request: getRequest(`/school/${heltz}/activity${search}`, who),
        params: { schoolId: heltz },
      }),
    ),
  );
  if (!res.data) return res;
  const read = await res.data.list;
  if (!read.ok) throw read.error;
  return { ...res, data: read.value };
};

describe("a school's activity", () => {
  it("shows the owner who did what, the admin by name", async () => {
    const owner = await signInCookies("owner@heltz.test");
    const res = await loadActivity(owner);
    expect(res.status).toBe(200);
    const event = res.data.events.find(
      (e: { student_link_id: string | null }) => e.student_link_id === added,
    );
    expect(event).toMatchObject({
      action: "student_invited",
      actor_role: "admin",
      branch_name: "Nairobi CBD",
      student_email: email,
    });
    expect(event.actor_name).toBeTruthy();
  });

  it("filters by what happened, and refuses nothing on a bad value", async () => {
    const owner = await signInCookies("owner@heltz.test");
    const only = await loadActivity(owner, "?awhat=student_invited");
    expect(
      only.data.events.every(
        (e: { action: string }) => e.action === "student_invited",
      ),
    ).toBe(true);
    const bad = await loadActivity(owner, "?awhat=drop_table");
    expect(bad.status).toBe(200);
  });

  it("shows an admin only what they did", async () => {
    const cbd = await signInCookies("cbd.admin@heltz.test");
    const res = await loadActivity(cbd);
    expect(
      res.data.events.some(
        (e: { student_link_id: string | null }) => e.student_link_id === added,
      ),
    ).toBe(false);
    const westlands = await signInCookies("westlands.admin@heltz.test");
    const mine = await loadActivity(westlands);
    expect(
      mine.data.events.some(
        (e: { student_link_id: string | null }) => e.student_link_id === added,
      ),
    ).toBe(true);
  });

  it("shows another school's owner nothing", async () => {
    const topgear = await signInCookies("owner@topgear.test");
    const res = await loadActivity(topgear);
    expect(res.data).toBeNull();
  });
});

describe("a student's history", () => {
  it("is on their page for every admin, with how they joined", async () => {
    const { data: amina } = await serviceClient()
      .from("school_student_links")
      .select("id")
      .eq("school_id", heltz)
      .eq("email", "amina@learner.test")
      .eq("status", "active")
      .single();
    const cbd = await signInCookies("cbd.admin@heltz.test");
    const res = await run(() =>
      studentLoader(
        routeArgs({
          request: getRequest(`/school/${heltz}/students/${amina!.id}`, cbd),
          params: { schoolId: heltz, linkId: amina!.id },
        }),
      ),
    );
    expect(res.status).toBe(200);
    expect(Array.isArray(res.data.history)).toBe(true);
    expect(["invite", "bulk", "school_code"]).toContain(
      res.data.student.source,
    );
  });
});
