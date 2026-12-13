/**
 * The school dashboard's loader and action as each person: the owner sees
 * every branch, a branch admin only theirs, another school's owner and its
 * own learners nothing;
 * actions validate, check the honeypot, and leave the database's guard the
 * last word.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { action, loader } from "~/routes/layouts/school-layout";

import { seededBranchId, serviceClient } from "../db/helpers";
import {
  flashOf,
  getRequest,
  postRequest,
  remixFields,
  routeArgs,
  run,
  signInCookies,
} from "./harness";

let schoolId = "";
let cbd = "";
let westlands = "";
const cookies: Record<string, string> = {};

beforeAll(async () => {
  const heltz = await serviceClient()
    .from("schools")
    .select("id")
    .eq("slug", "heltz")
    .single();
  schoolId = heltz.data!.id;
  cbd = await seededBranchId("heltz", "Nairobi CBD");
  westlands = await seededBranchId("heltz", "Westlands");
  for (const email of [
    "owner@heltz.test",
    "westlands.admin@heltz.test",
    "owner@topgear.test",
    "amina@learner.test",
  ]) {
    cookies[email] = await signInCookies(email);
  }
});

const path = () => `/school/${schoolId}`;
const load = (cookie?: string) =>
  run(() =>
    loader(
      routeArgs({
        request: getRequest(path(), cookie),
        params: { schoolId },
      }),
    ),
  );
const post = (fields: Record<string, string>, cookie?: string) =>
  run(() =>
    action(
      routeArgs({
        request: postRequest(path(), fields, cookie),
        params: { schoolId },
      }),
    ),
  );

describe("school dashboard loader", () => {
  it("tells a signed-out visitor to sign in", async () => {
    expect((await load()).data.state).toBe("signed-out");
  });

  it("shows the owner every branch's students and the team", async () => {
    const { data } = await load(cookies["owner@heltz.test"]);
    expect(data.state).toBe("ok");
    expect(data.role).toBe("owner");
    expect(data.canManage).toBe(true);
    // Every branch's: the base seed's two, and on the full demo (whose
    // history spreads students over all six) the rest, all the school's.
    const seen = new Set(
      data.students.map((s: { branchId: string }) => s.branchId),
    );
    expect(seen.has(cbd)).toBe(true);
    expect(seen.has(westlands)).toBe(true);
    const own = new Set(data.branches.map((b: { id: string }) => b.id));
    for (const id of seen) expect(own.has(id)).toBe(true);
  });

  it("shows a branch admin every branch, their own as the default, the team to read", async () => {
    const { data } = await load(cookies["westlands.admin@heltz.test"]);
    expect(data.role).toBe("admin");
    expect(data.canManage).toBe(false);
    // Member invites stay the owner's.
    expect(data.invites).toEqual([]);
    // An admin runs every branch (owner, 2026-11-30).
    const branchesSeen = new Set(
      data.students.map((s: { branchId: string }) => s.branchId),
    );
    expect(branchesSeen.has(cbd)).toBe(true);
    expect(branchesSeen.has(westlands)).toBe(true);
    expect(data.defaultBranchId).toBe(westlands);
    expect(data.assignedBranchIds).toEqual([westlands]);
    expect(data.team.length).toBeGreaterThanOrEqual(3);
    // ...but nothing that is the owner's alone.
    expect(data.profile).toBeNull();
    // The bank list is not on the dashboard at all (`/api/paystack-banks`).
    expect(data.banks).toBeUndefined();
  });

  it("turns another school's owner away", async () => {
    expect((await load(cookies["owner@topgear.test"])).data.state).toBe(
      "not-member",
    );
  });

  // A school that is live is public, so its own learner can read its row:
  // the team the database refuses them must still mean "not a member", not
  // an error page (a 500 before 2026-12-13).
  it("turns the school's own learner away", async () => {
    expect((await load(cookies["amina@learner.test"])).data.state).toBe(
      "not-member",
    );
  });

  it("sends DriveRush staff to the console, and refuses them students", async () => {
    const staff = await signInCookies("admin@driverush.test");
    const { data } = await load(staff);
    expect(data.state).toBe("staff");
    expect(data.schoolId).toBe(schoolId);
    expect(data.students).toBeUndefined();
    // Students are the school's: staff are refused before anything is read.
    const refused = await post(
      remixFields({
        intent: "release-student",
        linkId: crypto.randomUUID(),
      }),
      staff,
    );
    expect(refused.status).toBe(403);
  });
});

describe("school dashboard action", () => {
  it("refuses a signed-out post", async () => {
    expect(
      (await post({ intent: "release-student", linkId: crypto.randomUUID() }))
        .status,
    ).toBe(401);
  });

  it("refuses a post without the honeypot field", async () => {
    const request = new Request(`http://localhost${path()}`, {
      method: "POST",
      body: (() => {
        const f = new FormData();
        for (const [k, v] of Object.entries(
          remixFields({
            intent: "add-student",
            email: "x@y.co",
            branchId: cbd,
          }),
        ))
          f.set(k, v);
        return f;
      })(),
      headers: { Cookie: cookies["owner@heltz.test"]! },
    });
    const result = await run(() =>
      action(routeArgs({ request, params: { schoolId } })),
    );
    expect(result.status).toBe(400);
  });

  it("returns field errors from the same schema the browser uses", async () => {
    const { data } = await post(
      remixFields({
        intent: "add-student",
        email: "not-an-email",
        branchId: cbd,
      }),
      cookies["owner@heltz.test"],
    );
    expect(data.ok).toBe(false);
    expect(data.errors.email.message).toMatch(/full email address/);
  });

  it("lets a branch admin add a student to their branch", async () => {
    const email = `route-${crypto.randomUUID().slice(0, 8)}@routes.test`;
    const result = await post(
      remixFields({ intent: "add-student", email, branchId: westlands }),
      cookies["westlands.admin@heltz.test"],
    );
    expect(result.data.ok).toBe(true);
    expect(await flashOf(result.headers)).toMatch(/Invite sent/);
  });

  it("lets a branch admin add a student to another branch of their school", async () => {
    const result = await post(
      remixFields({
        intent: "add-student",
        email: `cbd-${crypto.randomUUID().slice(0, 8)}@routes.test`,
        branchId: cbd,
      }),
      cookies["westlands.admin@heltz.test"],
    );
    expect(result.data.ok).toBe(true);
  });

  it("leaves the database's guard the last word on another school's branch", async () => {
    const result = await post(
      remixFields({
        intent: "add-student",
        email: "nope@routes.test",
        branchId: await seededBranchId("topgear", "Thika Road"),
      }),
      cookies["westlands.admin@heltz.test"],
    );
    expect(result.data.ok).toBe(false);
    expect(await flashOf(result.headers)).toMatch(/cannot do that here/);
  });
});
