/**
 * `/api/me/notifications` (owner, 2026-11-30): a person's notifications for
 * the bell, and marking them read; only ever their own. Needs the local
 * stack with the fixture (`npm run db:reset`).
 */
import { beforeAll, describe, expect, it } from "vitest";

import { addStudent } from "~/database/schools/mutations";
import { action, loader } from "~/routes/api/me.notifications";

import {
  schoolIdBySlug,
  seededBranchId,
  serviceClient,
  signInWithPassword,
} from "../db/helpers";
import {
  getRequest,
  postRequest,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

let heltz = "";

beforeAll(async () => {
  heltz = await schoolIdBySlug("heltz");
  // Start from the seed's switches: the notifications journey (e2e) turns
  // the owner's "Students added" off and puts it back only at its end, so a
  // run stopped half way left this test without its notification.
  const { data: owner } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", "owner@heltz.test")
    .single();
  await serviceClient()
    .from("notification_preferences")
    .delete()
    .eq("user_id", owner!.id);
  // The CBD admin adds a student: the owner is told.
  const admin = await signInWithPassword("cbd.admin@heltz.test");
  const added = await addStudent(
    admin,
    await seededBranchId("heltz", "Nairobi CBD"),
    `bell-${crypto.randomUUID().slice(0, 8)}@routes.test`,
  );
  expect(added.error).toBeNull();
});

const load = (cookie: string, search = "") =>
  run(() =>
    loader(
      routeArgs({
        request: getRequest(`/api/me/notifications${search}`, cookie),
        params: {},
      }),
    ),
  );
const mark = (cookie: string, fields: Record<string, string>) =>
  run(() =>
    action(
      routeArgs({
        request: postRequest("/api/me/notifications", fields, cookie),
        params: {},
      }),
    ),
  );

describe("the bell", () => {
  it("lists the owner's notifications, and counts the school's unread", async () => {
    const owner = await signInCookies("owner@heltz.test");
    const res = await load(owner, `?school=${heltz}`);
    expect(res.status).toBe(200);
    expect(
      res.data.items.some(
        (n: { kind: string }) => n.kind === "student_invited",
      ),
    ).toBe(true);
    expect(
      res.data.counts.find((c: { schoolId: string }) => c.schoolId === heltz)
        ?.unread,
    ).toBeGreaterThan(0);
  });

  it("never marks another person's read", async () => {
    const { data: theirs } = await serviceClient()
      .from("notifications")
      .select("id, recipient_id")
      .is("read_at", null)
      .limit(1)
      .single();
    const someoneElse = await signInCookies("esther@learner.test");
    const res = await mark(someoneElse, { ids: theirs!.id });
    expect(res.data.marked).toBe(0);
    const { data: still } = await serviceClient()
      .from("notifications")
      .select("read_at")
      .eq("id", theirs!.id)
      .single();
    expect(still!.read_at).toBeNull();
  });

  it("marks all of a school's read for its owner", async () => {
    const owner = await signInCookies("owner@heltz.test");
    const res = await mark(owner, { all: "1", school: heltz });
    expect(res.data.ok).toBe(true);
    const after = await load(owner, `?school=${heltz}`);
    expect(
      after.data.counts.find((c: { schoolId: string }) => c.schoolId === heltz)
        ?.unread ?? 0,
    ).toBe(0);
  });

  it("refuses a request that says neither which nor all", async () => {
    const owner = await signInCookies("owner@heltz.test");
    const res = await mark(owner, { ids: "not-a-uuid" });
    expect(res.status).toBe(400);
  });
});
