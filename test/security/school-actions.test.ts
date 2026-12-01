/**
 * Pen test: the school dashboard's and the console's actions, as an
 * attacker who has an account and writes the requests by hand.
 *
 *   - one `intent` checked, another done (the staff check reads the first,
 *     the inline actions read the last);
 *   - ids from the form that belong to another school or another branch;
 *   - DriveRush staff on what is the school's alone: students, the price,
 *     the bank.
 *
 * Each case says what the attacker tried and checks the database, not only
 * the answer: nothing changed.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  seededBranchId,
  serviceClient,
  signInWithPassword,
} from "../db/helpers";
import { flashOf, remixFields, signInCookies } from "../routes/harness";
import {
  linkStatus,
  makeAccount,
  newSchool,
  postConsole,
  postSchool,
  rawPost,
  stubNetwork,
} from "./support";

let heltz = "";
let topgear = "";
let cbd = "";
let westlands = "";
let aminaLink = "";
let heltzAdminMember = "";
let heltzInvite = "";
const cookie: Record<string, string> = {};

beforeAll(async () => {
  stubNetwork();
  const db = serviceClient();
  const schools = await db.from("schools").select("id, slug");
  heltz = schools.data!.find((s) => s.slug === "heltz")!.id;
  topgear = schools.data!.find((s) => s.slug === "topgear")!.id;
  cbd = await seededBranchId("heltz", "Nairobi CBD");
  westlands = await seededBranchId("heltz", "Westlands");
  const amina = await db
    .from("school_student_links")
    .select("id")
    .eq("email", "amina@learner.test")
    .eq("status", "active")
    .single();
  aminaLink = amina.data!.id;
  for (const email of [
    "admin@driverush.test",
    "owner@heltz.test",
    "owner@topgear.test",
    "westlands.admin@heltz.test",
  ]) {
    cookie[email] = await signInCookies(email);
  }
  const members = await db
    .from("school_members")
    .select("id, role")
    .eq("school_id", heltz)
    .eq("role", "admin")
    .limit(1)
    .single();
  heltzAdminMember = members.data!.id;
  // A pending admin invite at Heltz, made by its owner.
  const invited = `sec-invite-${crypto.randomUUID().slice(0, 6)}@security.test`;
  await postSchool(
    heltz,
    rawPost(
      `/school/${heltz}`,
      Object.entries(
        remixFields({ intent: "add-admin", email: invited, branchIds: [cbd] }),
      ),
      cookie["owner@heltz.test"],
    ),
  );
  const invite = await db
    .from("school_member_invites")
    .select("id")
    .eq("email", invited)
    .single();
  heltzInvite = invite.data!.id;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  // Put Heltz's price back if an attack ever got through.
  await serviceClient()
    .from("school_payment_settings")
    .update({ price_kes: 700 })
    .eq("school_id", heltz);
});

const at = (schoolId: string) => `/school/${schoolId}`;

describe("one intent checked, another done", () => {
  it("staff cannot slip a student change behind a staff intent", async () => {
    const res = await postSchool(
      heltz,
      rawPost(
        at(heltz),
        [
          ["intent", "cancel-invite"],
          ["intent", "release-student"],
          ["linkId", aminaLink],
          ["inviteId", crypto.randomUUID()],
        ],
        cookie["admin@driverush.test"],
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await flashOf(res.headers)).toMatch(/not sent properly/i);
    expect((await linkStatus(aminaLink))!.status).toBe("active");
  });

  it("the console refuses a form with two intents", async () => {
    const res = await postConsole(
      rawPost(
        "/console",
        [
          ["intent", "set-pass-code"],
          ["intent", "set-status"],
          ["schoolId", topgear],
          ["status", "suspended"],
        ],
        cookie["admin@driverush.test"],
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    const { data } = await serviceClient()
      .from("schools")
      .select("status")
      .eq("id", topgear)
      .single();
    expect(data!.status).toBe("active");
  });
});

describe("another school's ids in my own school's form", () => {
  const asTopGear = (fields: Record<string, unknown>, raw = false) =>
    postSchool(
      topgear,
      rawPost(
        at(topgear),
        Object.entries(
          raw ? (fields as Record<string, string>) : remixFields(fields),
        ),
        cookie["owner@topgear.test"],
      ),
    );

  it("cannot add a student to another school's branch", async () => {
    const email = `sec-idor-${crypto.randomUUID().slice(0, 6)}@security.test`;
    const res = await asTopGear({
      intent: "add-student",
      email,
      branchId: cbd,
    });
    expect(res.status).toBe(400);
    const { count } = await serviceClient()
      .from("school_student_links")
      .select("id", { count: "exact", head: true })
      .eq("email", email);
    expect(count).toBe(0);
  });

  it("cannot rename or close another school's branch", async () => {
    await asTopGear({
      intent: "update-branch",
      branchId: cbd,
      name: "Taken over",
      town: "",
      isActive: false,
    });
    await asTopGear({
      intent: "update-branch-details",
      branchId: cbd,
      address: "Somewhere else",
      lat: "",
      lng: "",
      phone: "",
    });
    const { data } = await serviceClient()
      .from("school_branches")
      .select("name, is_active")
      .eq("id", cbd)
      .single();
    expect(data).toEqual({ name: "Nairobi CBD", is_active: true });
  });

  it("cannot add an admin with another school's branches", async () => {
    const email = `sec-idor-${crypto.randomUUID().slice(0, 6)}@security.test`;
    const res = await asTopGear({
      intent: "add-admin",
      email,
      branchIds: [cbd],
    });
    expect(res.status).toBe(400);
    const { count } = await serviceClient()
      .from("school_member_invites")
      .select("id", { count: "exact", head: true })
      .eq("email", email);
    expect(count).toBe(0);
  });

  it("cannot release, withdraw, move or resend another school's student", async () => {
    for (const intent of [
      "release-student",
      "cancel-student",
      "resend-student",
    ]) {
      const res = await asTopGear({ intent, linkId: aminaLink }, true);
      expect(res.status, intent).toBe(400);
    }
    const tg = await serviceClient()
      .from("school_branches")
      .select("id")
      .eq("school_id", topgear)
      .limit(1)
      .single();
    await asTopGear(
      { intent: "move-student", linkId: aminaLink, branchId: tg.data!.id },
      true,
    );
    expect(await linkStatus(aminaLink)).toEqual({
      status: "active",
      branch_id: cbd,
    });
  });

  it("cannot remove, re-branch or withdraw another school's admins and invites", async () => {
    await asTopGear(
      { intent: "remove-admin", memberId: heltzAdminMember },
      true,
    );
    await asTopGear({ intent: "cancel-invite", inviteId: heltzInvite }, true);
    await asTopGear({ intent: "resend-invite", inviteId: heltzInvite }, true);
    await asTopGear({
      intent: "set-admin-branches",
      memberId: heltzAdminMember,
      branchIds: [westlands],
    });
    const db = serviceClient();
    const member = await db
      .from("school_members")
      .select("id")
      .eq("id", heltzAdminMember)
      .maybeSingle();
    expect(member.data).not.toBeNull();
    const invite = await db
      .from("school_member_invites")
      .select("status, sent_count")
      .eq("id", heltzInvite)
      .single();
    expect(invite.data!).toEqual({ status: "pending", sent_count: 1 });
  });

  it("a branch admin cannot reach a student through a school they do not run", async () => {
    // An admin runs every branch of their own school (owner, 2026-11-30),
    // never another school's: posting Heltz's student to Topgear's dashboard
    // is turned away before anything changes.
    const res = await postSchool(
      topgear,
      rawPost(
        at(topgear),
        [
          ["intent", "release-student"],
          ["linkId", aminaLink],
        ],
        cookie["westlands.admin@heltz.test"],
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await linkStatus(aminaLink))!.status).toBe("active");
  });

  it("another school's owner cannot release a Heltz student", async () => {
    const res = await postSchool(
      heltz,
      rawPost(
        at(heltz),
        [
          ["intent", "release-student"],
          ["linkId", aminaLink],
        ],
        cookie["owner@topgear.test"],
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await linkStatus(aminaLink))!.status).toBe("active");
  });

  it("a branch admin cannot change the price, the profile or the team", async () => {
    const admin = cookie["westlands.admin@heltz.test"];
    for (const fields of [
      { intent: "set-pass-price", priceKes: 400 },
      { intent: "add-branch", name: "Mine now", town: "" },
      { intent: "add-admin", email: "x@security.test", branchIds: [westlands] },
    ]) {
      const res = await postSchool(
        heltz,
        rawPost(at(heltz), Object.entries(remixFields(fields)), admin),
      );
      expect(res.status, fields.intent).toBeGreaterThanOrEqual(400);
    }
    const { data } = await serviceClient()
      .from("school_payment_settings")
      .select("price_kes")
      .eq("school_id", heltz)
      .single();
    expect(data!.price_kes).toBe(700);
  });
});

describe("DriveRush staff and what is the school's", () => {
  it("staff cannot set a school's price through the API", async () => {
    const staff = await signInWithPassword("admin@driverush.test");
    const { error } = await staff.rpc("school_set_pass_price", {
      p_school_id: heltz,
      p_price_kes: 351,
    });
    expect(error?.code).toBe("42501");
    const { data } = await serviceClient()
      .from("school_payment_settings")
      .select("price_kes")
      .eq("school_id", heltz)
      .single();
    expect(data!.price_kes).toBe(700);
  });

  it("staff cannot change students through the API", async () => {
    const staff = await signInWithPassword("admin@driverush.test");
    const released = await staff.rpc("school_release_student", {
      p_link_id: aminaLink,
    });
    expect(released.error?.code).toBe("42501");
    const added = await staff.rpc("school_add_student", {
      p_branch_id: cbd,
      p_email: "staff-added@security.test",
    });
    expect(added.error?.code).toBe("42501");
  });

  it("only su set a school's bank directly", async () => {
    const res = await postConsole(
      rawPost(
        "/console",
        Object.entries(
          remixFields({
            intent: "set-up-payments",
            schoolId: topgear,
            code: "TOPGEAR",
            bankCode: "68",
            accountNumber: "0123454321",
            accountName: "Not The School",
          }),
        ),
        cookie["admin@driverush.test"],
      ),
    );
    expect(res.status).toBe(403);
  });

  it("the owner of a suspended school cannot change it", async () => {
    const school = await newSchool("paused");
    const su = await signInWithPassword("su@driverush.test");
    await su.rpc("admin_set_school_status", {
      p_school_id: school.schoolId,
      p_status: "suspended",
    });
    const res = await postSchool(
      school.schoolId,
      rawPost(
        at(school.schoolId),
        Object.entries(
          remixFields({ intent: "add-branch", name: "Second", town: "" }),
        ),
        school.ownerCookie,
      ),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    const { count } = await serviceClient()
      .from("school_branches")
      .select("id", { count: "exact", head: true })
      .eq("school_id", school.schoolId);
    expect(count).toBe(1);
  });

  it("a learner cannot reach the console's or a school's actions", async () => {
    const learner = await makeAccount("sec-learner");
    const learnerCookie = await signInCookies(learner.email);
    const asConsole = await postConsole(
      rawPost(
        "/console",
        Object.entries(
          remixFields({
            intent: "set-status",
            schoolId: topgear,
            status: "suspended",
          }),
        ),
        learnerCookie,
      ),
    );
    expect(asConsole.status).toBe(403);
    const asSchool = await postSchool(
      heltz,
      rawPost(
        at(heltz),
        [
          ["intent", "release-student"],
          ["linkId", aminaLink],
        ],
        learnerCookie,
      ),
    );
    expect(asSchool.status).toBe(403);
  });
});
